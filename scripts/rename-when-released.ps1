# 等待 Codex 完全退出后，把项目目录 107_Code_kanban 改名为 107_Codex_kanban。
# ChatGPT 与 codex(app-server) 都消失并连续 3 次检测通过后才动手，
# 避免在应用退出/重启的瞬间抢跑；改名失败会重试，结果写入 JSON。
param(
    [string]$OldPath = "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Code_kanban",
    [string]$NewPath = "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Codex_kanban",
    [int]$MaxMinutes = 480
)

$parent = Split-Path -Parent $OldPath
$logPath = Join-Path $parent "rename-when-released.log"
$resultPath = Join-Path $parent "rename-when-released-result.json"

function Write-Log([string]$text) {
    $line = (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + " " + $text
    Add-Content -LiteralPath $logPath -Value $line -Encoding utf8
}

function Write-Result([string]$status, [string]$detail) {
    $payload = [ordered]@{
        status    = $status
        detail    = $detail
        oldPath   = $OldPath
        newPath   = $NewPath
        newExists = (Test-Path -LiteralPath $NewPath)
        oldExists = (Test-Path -LiteralPath $OldPath)
        time      = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    }
    $json = $payload | ConvertTo-Json -Depth 4
    [System.IO.File]::WriteAllText($resultPath, $json, (New-Object System.Text.UTF8Encoding($false)))
}

Write-Log "watcher start: $OldPath -> $NewPath"
$deadline = (Get-Date).AddMinutes($MaxMinutes)
$quiet = 0
$finished = $false

while ((Get-Date) -lt $deadline) {
    if (Test-Path -LiteralPath $NewPath) {
        Write-Log "already renamed: $NewPath"
        Write-Result "already-renamed" "target path already exists"
        $finished = $true
        break
    }
    if (-not (Test-Path -LiteralPath $OldPath)) {
        Write-Log "abort: source missing: $OldPath"
        Write-Result "source-missing" "old path does not exist"
        $finished = $true
        break
    }

    $busy = Get-Process -Name "ChatGPT","codex" -ErrorAction SilentlyContinue
    if ($busy) {
        $quiet = 0
        Start-Sleep -Seconds 10
        continue
    }

    $quiet = $quiet + 1
    if ($quiet -lt 3) {
        Start-Sleep -Seconds 10
        continue
    }

    try {
        [System.IO.Directory]::Move($OldPath, $NewPath)
        Write-Log "renamed ok"
        $detail = "directory moved successfully"
        try {
            New-Item -ItemType Junction -Path $OldPath -Target $NewPath -ErrorAction Stop | Out-Null
            Write-Log "junction created: $OldPath -> $NewPath"
            $detail = "moved; compatibility junction kept at old path so the running project still resolves"
        }
        catch {
            Write-Log ("junction failed: " + $_.Exception.Message)
            $detail = "moved; junction not created"
        }
        Write-Result "renamed" $detail
        $finished = $true
        break
    }
    catch {
        Write-Log ("retry failed: " + $_.Exception.Message)
        $quiet = 0
    }
    Start-Sleep -Seconds 10
}

if (-not $finished) {
    Write-Log "timeout after $MaxMinutes minutes"
    Write-Result "timeout" "watcher deadline reached"
}

Write-Log "watcher exit"