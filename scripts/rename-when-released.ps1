# 等待 Codex 完全退出后，把项目目录 107_Code_kanban 改名为 107_Codex_kanban。
# 只在连续 3 次检测（每次间隔 10 秒）都确认 ChatGPT 进程不存在时才动手，
# 避免在应用退出/重启的瞬间抢跑。
param(
    [string]$OldPath = "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Code_kanban",
    [string]$NewPath = "D:\20日常辅助应用\2010AI类\201013Codex\Codex_xm\107_Codex_kanban",
    [int]$MaxMinutes = 480
)

$logPath = Join-Path (Split-Path -Parent $OldPath) "rename-when-released.log"

function Write-Log([string]$text) {
    $line = (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + " " + $text
    Add-Content -LiteralPath $logPath -Value $line -Encoding utf8
}

Write-Log "watcher start: $OldPath -> $NewPath"
$deadline = (Get-Date).AddMinutes($MaxMinutes)
$quiet = 0

while ((Get-Date) -lt $deadline) {
    $app = Get-Process -Name "ChatGPT" -ErrorAction SilentlyContinue
    if ($app) {
        $quiet = 0
        Start-Sleep -Seconds 10
        continue
    }

    $quiet = $quiet + 1
    if ($quiet -lt 3) {
        Start-Sleep -Seconds 10
        continue
    }

    if (Test-Path -LiteralPath $NewPath) {
        Write-Log "abort: target already exists: $NewPath"
        break
    }
    if (-not (Test-Path -LiteralPath $OldPath)) {
        Write-Log "abort: source missing: $OldPath"
        break
    }

    try {
        [System.IO.Directory]::Move($OldPath, $NewPath)
        Write-Log "renamed ok"
        break
    }
    catch {
        Write-Log ("retry failed: " + $_.Exception.Message)
        $quiet = 0
    }
    Start-Sleep -Seconds 10
}

Write-Log "watcher exit"
