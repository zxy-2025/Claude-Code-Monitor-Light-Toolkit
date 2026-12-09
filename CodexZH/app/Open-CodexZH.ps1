# Open-CodexZH.ps1 —— 静默启动 Codex（中文界面）
#
# 与 Launch-CodexZH.ps1 相同的原生汉化方案，但完全无窗口输出，
# 适合放到桌面快捷方式 / 开始菜单 / 开机启动项里。
#
# 行为：
#   - Codex 已在运行：直接聚焦已有窗口，不重复启动
#     （重启会丢失用户未保存的会话，这一步必须保留）
#   - 否则：以 mock Statsig 映射参数启动 Codex，启动即中文
$ErrorActionPreference = 'Stop'

$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    try { $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path } catch { }
}
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    $scriptRoot = (Get-Location).Path
}

function Get-CodexAumid {
    # Cached AUMID: Get-AppxPackage alone costs ~1s. The AUMID only changes
    # when the Codex package is updated; Launch-CodexZH.ps1 refreshes the very
    # same cache file and retries if the cached value ever goes stale.
    $cacheFile = [System.IO.Path]::Combine($scriptRoot, 'mock', 'aumid.txt')
    try {
        if ([System.IO.File]::Exists($cacheFile)) {
            $cached = ([System.IO.File]::ReadAllText($cacheFile)).Trim()
            if ($cached -match '!') { return $cached }
        }
    }
    catch { }

    $package = Get-AppxPackage -Name OpenAI.Codex |
        Sort-Object Version -Descending |
        Select-Object -First 1
    if ($null -eq $package) { return $null }

    $manifestPath = Join-Path $package.InstallLocation 'AppxManifest.xml'
    [xml]$manifest = Get-Content -Raw -LiteralPath $manifestPath
    $application = @($manifest.Package.Applications.Application) |
        Where-Object { $_.Id -eq 'App' } |
        Select-Object -First 1
    if ($null -eq $application) { return $null }

    $aumid = "$($package.PackageFamilyName)!$($application.Id)"
    try { [System.IO.File]::WriteAllText($cacheFile, $aumid) } catch { }
    return $aumid
}

function Get-CodexMain {
    @(Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" -ErrorAction SilentlyContinue |
        Where-Object {
            $_.CommandLine -and
            $_.CommandLine -notmatch '--type=' -and
            $_.CommandLine -notmatch 'crashpad-handler'
        })
}

# 已在运行 → 只做聚焦，不带参数重启（重启会丢失用户未保存的会话）
$running = @(Get-CodexMain)
if ($running.Count -gt 0) {
    try {
        $aumid = Get-CodexAumid
        if ($aumid) {
            Start-Process 'explorer.exe' -ArgumentList "shell:AppsFolder\${aumid}!App" | Out-Null
        }
    }
    catch {
        # 聚焦失败也不影响，实例已在运行
    }
    exit 0
}

try {
    & ([scriptblock]::Create((Get-Content -Raw -LiteralPath ([System.IO.Path]::Combine($scriptRoot, 'Launch-CodexZH.ps1')))))
}
catch {
    # 兜底：mock 不可用时仍然启动 Codex，只是界面为英文
    try {
        $aumid = Get-CodexAumid
        if (-not $aumid) { $aumid = 'OpenAI.Codex_2p2nqsd0c76g0!App' }
        Start-Process 'explorer.exe' -ArgumentList "shell:AppsFolder\${aumid}!App" | Out-Null
    }
    catch {
        exit 1
    }
}
