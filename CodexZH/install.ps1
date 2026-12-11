# install.ps1 —— CodexZH 一键部署（可迁移版）
#
# 用法：
#   方式 A：把整个 CodexZH-portable 文件夹拷到目标电脑，双击 install.cmd
#   方式 B：powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
#
# 可选参数：
#   -InstallDir <路径>   安装目录，默认 %LOCALAPPDATA%\CodexZH
#   -NoAutoStart         不注册开机自启
#   -NoShortcuts         不创建桌面 / 开始菜单快捷方式
#   -Uninstall           执行卸载（等价于运行 uninstall.ps1）
#
# 部署过程：
#   1. 环境自检（Node.js / Codex MSIX 包 / 443 端口占用）
#   2. 复制程序文件到安装目录
#   3. 依据随包私钥重新计算 SPKI 白名单（保证与本机证书一致）
#   4. 注册开机自启（注册表 Run 项 + 启动文件夹，双保险）
#   5. 创建桌面 / 开始菜单快捷方式
#   6. 启动整套栈并做健康检查
#
# 全程无需管理员权限：所有写入都在当前用户目录下。

param(
    [string]$InstallDir = '',
    [switch]$NoAutoStart,
    [switch]$NoShortcuts,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'

$PackageRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$SourceDir = Join-Path $PackageRoot 'app'

function Write-Step { param($m) Write-Host "[*] $m" -ForegroundColor Cyan }
function Write-Ok   { param($m) Write-Host "[OK] $m" -ForegroundColor Green }
function Write-Warn { param($m) Write-Host "[!] $m" -ForegroundColor Yellow }
function Write-Err  { param($m) Write-Host "[X] $m" -ForegroundColor Red }

# ---------------------------------------------------------------- 卸载
if ($Uninstall) {
    Write-Step 'Uninstalling CodexZH...'
    $dir = if ($InstallDir) { $InstallDir } else { Join-Path $env:LOCALAPPDATA 'CodexZH' }

    # 停掉所有相关进程
    foreach ($name in @('ChatGPT')) {
        Get-Process -Name $name -ErrorAction SilentlyContinue | ForEach-Object {
            try { & taskkill.exe /F /IM $name /T | Out-Null } catch { }
        }
    }
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*CodexZH*' } |
        ForEach-Object { try { & taskkill.exe /F /PID $_.ProcessId /T | Out-Null } catch { } }
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*CodexZH-Watch.ps1*' } |
        ForEach-Object { try { & taskkill.exe /F /PID $_.ProcessId /T | Out-Null } catch { } }

    # 移除自启
    $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    try { Remove-ItemProperty -Path $runKey -Name 'CodexZH' -ErrorAction SilentlyContinue } catch { }

    $startup = [Environment]::GetFolderPath('Startup')
    Get-ChildItem -Path $startup -Filter 'CodexZH*' -ErrorAction SilentlyContinue |
        ForEach-Object { try { Remove-Item $_.FullName -Force } catch { } }

    # 移除快捷方式
    $desktop = [Environment]::GetFolderPath('Desktop')
    $startMenu = Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'
    foreach ($p in @($desktop, $startMenu)) {
        Get-ChildItem -Path $p -Filter 'Codex 中文.lnk' -Recurse -ErrorAction SilentlyContinue |
            ForEach-Object { try { Remove-Item $_.FullName -Force } catch { } }
    }

    if (Test-Path $dir) {
        Write-Step "Removing $dir ..."
        try { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue } catch { }
    }
    Write-Ok 'Uninstalled.'
    exit 0
}

# ---------------------------------------------------------------- 安装
Write-Host ''
Write-Host '  CodexZH - native Chinese UI for Codex (seamless, no injection)' -ForegroundColor Green
Write-Host '  ============================================================' -ForegroundColor Green
Write-Host ''

if (-not $InstallDir) {
    $InstallDir = Join-Path $env:LOCALAPPDATA 'CodexZH'
}
$InstallDir = [System.IO.Path]::GetFullPath($InstallDir)

# ---- 1. 环境自检 ----
Write-Step 'Checking prerequisites...'

$nodeExe = $null
foreach ($c in @(
    (Join-Path ${env:ProgramFiles} 'nodejs\node.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe')
)) {
    if ($c -and (Test-Path $c)) { $nodeExe = $c; break }
}
if (-not $nodeExe) {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) { $nodeExe = $cmd.Source }
}
if (-not $nodeExe) {
    Write-Err 'Node.js not found. Install Node.js (>= 18) first: https://nodejs.org'
    exit 1
}
Write-Ok "Node.js: $nodeExe"

$pkg = Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue |
    Sort-Object Version -Descending | Select-Object -First 1
if (-not $pkg) {
    Write-Warn 'OpenAI.Codex MSIX package not found for the current user.'
    Write-Warn 'The launcher will still be installed; install Codex later and re-run install.ps1.'
} else {
    Write-Ok "Codex package: $($pkg.PackageFullName)"
}

$port443 = Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue
if ($port443) {
    $owner = $port443 | Select-Object -First 1
    Write-Warn "Port 443 is already in use by PID $($owner.OwningProcess)."
    Write-Warn 'The mock Statsig service needs 443; close that program or this deployment will fall back to English.'
}

# ---- 2. 复制程序 ----
Write-Step "Installing to $InstallDir ..."
if (Test-Path $InstallDir) {
    Get-ChildItem -Path $InstallDir -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Extension -in @('.mjs', '.ps1', '.cmd', '.vbs', '.pem', '.txt') } |
        ForEach-Object { try { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue } catch { } }
} else {
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
}
Copy-Item -Path (Join-Path $SourceDir '*') -Destination $InstallDir -Recurse -Force
Write-Ok 'Program files copied.'

# ---- 3. 重算 SPKI 白名单 ----
# 必须与随包私钥匹配，否则 Chromium 会拒绝自签证书，映射静默失效。
$spki = $null
try {
    $spki = (& $nodeExe (Join-Path $InstallDir 'mock\spki.mjs') (Join-Path $InstallDir 'mock\key.pem') 2>$null | Out-String).Trim()
} catch { }
if ($spki) {
    [System.IO.File]::WriteAllText((Join-Path $InstallDir 'mock\spki.txt'), $spki)
    Write-Ok "SPKI whitelist regenerated: $spki"
} else {
    Write-Warn 'Could not recompute the SPKI whitelist; falling back to --ignore-certificate-errors.'
}

# ---- 4. 开机自启 ----
if (-not $NoAutoStart) {
    Write-Step 'Registering auto-start...'
    $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    try {
        New-Item -Path $runKey -Force | Out-Null
        Set-ItemProperty -Path $runKey -Name 'CodexZH' -Value "wscript.exe `"$InstallDir\CodexZH-Start.vbs`""
        Write-Ok 'Registry Run entry created (HKCU\...\Run\CodexZH).'
    } catch {
        Write-Warn "Could not write the registry Run entry: $($_.Exception.Message)"
    }

    $startup = [Environment]::GetFolderPath('Startup')
    $startupCmd = Join-Path $startup 'CodexZH-Mock.cmd'
    $body = @"
@echo off
rem CodexZH auto-start (redundant entry, path-independent).
wscript.exe "$InstallDir\CodexZH-Start.vbs"
exit /b 0
"@
    try {
        # 用系统 ANSI 代码页写 .cmd：cmd.exe 按当前代码页读取批处理，
        # 若路径中含中文，UTF-8 无 BOM 会变成乱码导致自启失效。
        [System.IO.File]::WriteAllText($startupCmd, $body, [System.Text.Encoding]::Default)
        Write-Ok "Startup-folder entry created: $startupCmd"
    } catch {
        Write-Warn "Could not create the startup-folder entry: $($_.Exception.Message)"
    }
}

# ---- 5. 快捷方式 ----
if (-not $NoShortcuts) {
    Write-Step 'Creating shortcuts...'
    $shell = New-Object -ComObject WScript.Shell

    $targets = @(
        @{ Dir = [Environment]::GetFolderPath('Desktop');                 Name = 'Codex 中文.lnk' },
        @{ Dir = (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'); Name = 'Codex 中文.lnk' }
    )
    foreach ($t in $targets) {
        try {
            if (-not (Test-Path $t.Dir)) { New-Item -ItemType Directory -Path $t.Dir -Force | Out-Null }
            $lnk = $shell.CreateShortcut((Join-Path $t.Dir $t.Name))
            # 直接指向 powershell.exe 而不是 .cmd，避免每次点击闪一个黑框。
            $lnk.TargetPath       = 'powershell.exe'
            $lnk.Arguments        = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstallDir\Open-CodexZH.ps1`""
            $lnk.WorkingDirectory = $InstallDir
            $lnk.IconLocation     = "$env:SystemRoot\System32\shell32.dll,13"
            $lnk.Description      = 'Codex with native Chinese UI'
            $lnk.Save()
            Write-Ok "Shortcut: $(Join-Path $t.Dir $t.Name)"
        } catch {
            Write-Warn "Could not create shortcut in $($t.Dir): $($_.Exception.Message)"
        }
    }
}

# ---- 6. 启动 + 健康检查 ----
Write-Step 'Starting CodexZH...'
Start-Process -FilePath 'wscript.exe' -ArgumentList "`"$InstallDir\CodexZH-Start.vbs`"" -WindowStyle Hidden

$healthy = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 250
    try {
        & $nodeExe (Join-Path $InstallDir 'mock\health.mjs') 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $healthy = $true; break }
    } catch { }
}
if ($healthy) {
    Write-Ok 'Mock Statsig service is healthy (port 443 responding).'
} else {
    Write-Warn 'Mock service did not become healthy in 10s. Check logs:'
    Write-Warn "  $InstallDir\mock\startup.log"
    Write-Warn "  $InstallDir\mock\daemon.log"
}

Write-Host ''
Write-Host '  Done. Codex now starts in Chinese:' -ForegroundColor Green
Write-Host '   * taskbar / start menu / MSIX icon  -> caught by the guard (~3.5s)' -ForegroundColor Gray
Write-Host '   * the "Codex 中文" shortcut          -> Chinese from the first frame' -ForegroundColor Gray
Write-Host ''
Write-Step 'Applying Chinese skill & plugin descriptions...'
$localeMjs = Join-Path (Join-Path (Join-Path $InstallDir 'app') 'locale') 'apply.mjs'
if (Test-Path $localeMjs) {
    $env:CODEXZH_LOCALE_QUIET = '1'
    & $nodeExe $localeMjs 2>&1 | Out-Null
    Remove-Item Env:CODEXZH_LOCALE_QUIET -ErrorAction SilentlyContinue
    Write-Ok 'Skill & plugin descriptions localized.'
} else {
    Write-Warn "locale/apply.mjs not found, skipping localization."
}

Write-Host "  Logs: $InstallDir\guard.log, $InstallDir\mock\startup.log" -ForegroundColor Gray
Write-Host "  Uninstall: powershell -File `"$PackageRoot\install.ps1`" -Uninstall" -ForegroundColor Gray
Write-Host ''
