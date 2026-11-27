<#
  Start the dashboard if it is not already running, then open it.

  The dashboard is served by the Electron desktop app, so closing its window
  stops the server and http://localhost:4820/ answers "Failed to fetch". This
  script brings it back without hunting through the Start menu.

  @author Son Nguyen <hoangson091104@gmail.com>
#>
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Write-Step "Checking the dashboard"

$listening = Get-NetTCPConnection -LocalPort 4820 -State Listen -ErrorAction SilentlyContinue

if ($listening) {
    Write-Ok "The dashboard is already running on http://localhost:4820/"
} else {
    if (-not (Test-Path -LiteralPath $script:AppExe)) {
        Write-Err "Desktop app not found: $($script:AppExe)"
        Write-Err "Install Claude Code Monitor first, then re-run this launcher."
        exit 1
    }

    Write-Info "Starting the desktop app..."
    Start-Process -FilePath $script:AppExe -WindowStyle Normal

    $ready = $false
    for ($attempt = 1; $attempt -le 30; $attempt++) {
        Start-Sleep -Seconds 1
        if (Get-NetTCPConnection -LocalPort 4820 -State Listen -ErrorAction SilentlyContinue) {
            $ready = $true
            break
        }
    }

    if (-not $ready) {
        Write-Err "The app started but never opened port 4820. Check the app window for an error."
        exit 1
    }
    Write-Ok "Started."
}

Write-Step "Checking the server"
$apiOk = $false
for ($attempt = 1; $attempt -le 20; $attempt++) {
    try {
        $probe = Invoke-WebRequest -Uri "http://127.0.0.1:4820/api/stats" -UseBasicParsing -TimeoutSec 5
        if ($probe.StatusCode -eq 200) {
            $apiOk = $true
            break
        }
    } catch {
        Start-Sleep -Seconds 1
    }
}

if ($apiOk) {
    Write-Ok "API responding."
} else {
    Write-Warn "The page loads but the API is not answering yet; give it a few seconds and reload."
}

Write-Step "Opening the dashboard"
Start-Process "http://localhost:4820/"

Write-Ok "Installed version: $(Get-InstalledVersion)"
Write-Info "Keep the dashboard window open - closing it stops the server."
exit 0
