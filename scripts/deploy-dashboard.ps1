<#
  Build the themed dashboard and deploy it into the installed desktop app.

  This is the local half of `update-light-theme.ps1`: it does not touch Git and
  never pushes anything, so it is safe to run while iterating on the Codex
  ecosystem page.

  Usage:
    powershell -ExecutionPolicy Bypass -File deploy-dashboard.ps1             # build, deploy, restart
    powershell -ExecutionPolicy Bypass -File deploy-dashboard.ps1 -SkipBuild  # ship the current dist only

  The app is asked to close its window first; it is only terminated when it
  refuses to exit on its own.
#>
param([switch]$SkipBuild)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Assert-Tooling

$distDir = Join-Path $script:SourceDir "client\dist"

if (-not $SkipBuild) {
    Write-Step "Building the dashboard client"
    $build = Invoke-Native -Exe "npm" -NativeArgs @("run", "build") -WorkingDir (Join-Path $script:SourceDir "client")
    if ($build -ne 0) {
        Write-Err "Build failed; the installed dashboard was left untouched."
        exit 1
    }
    Write-Ok "Build finished."
}

if (-not (Test-Path -LiteralPath $distDir)) {
    Write-Err "No build output at $distDir. Run without -SkipBuild."
    exit 1
}

Write-Step "Closing the running dashboard"
$running = @(Get-Process -Name "Claude Code Monitor" -ErrorAction SilentlyContinue)
if ($running.Count -eq 0) {
    Write-Info "The dashboard was not running."
} else {
    foreach ($proc in $running) {
        if ($proc.MainWindowHandle -ne 0) {
            $null = $proc.CloseMainWindow()
        }
    }
    $deadline = (Get-Date).AddSeconds(20)
    while (@(Get-Process -Name "Claude Code Monitor" -ErrorAction SilentlyContinue).Count -gt 0 -and (Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 500
    }
    $still = @(Get-Process -Name "Claude Code Monitor" -ErrorAction SilentlyContinue)
    if ($still.Count -gt 0) {
        Write-Warn "The window did not close by itself; terminating the remaining processes."
        $still | Stop-Process
        Start-Sleep -Seconds 3
    }
    Write-Ok "Dashboard closed."
}

Write-Step "Deploying the client bundle"
try {
    Copy-Tree -From $distDir -To $script:AppDist
} catch {
    Write-Err "Deploy failed: $_"
    Write-Err "The installed dashboard bundle was not replaced."
    exit 1
}
Write-Ok "Deployed to $($script:AppDist)"

Write-Step "Installing the server add-ons"
try {
    $patcher = Join-Path $script:ToolRoot "scripts\deploy-server-addons.cjs"
    $patchCode = Invoke-Native -Exe "node" -NativeArgs @($patcher, $script:AppMain, $script:SourceDir) -WorkingDir $script:ToolRoot -Quiet
    if ($patchCode -ne 0) {
        throw "deploy-server-addons.cjs exited with code $patchCode"
    }
    Write-Ok "Server add-ons installed."
} catch {
    Write-Warn "Server add-ons could not be installed: $_"
}

Write-Step "Starting the dashboard"
Start-MonitorApp

Write-Step "Verifying the local endpoints"
$ready = $false
for ($attempt = 1; $attempt -le 10; $attempt++) {
    try {
        $root = Invoke-WebRequest -Uri "http://127.0.0.1:4820/" -UseBasicParsing -TimeoutSec 5
        $api = Invoke-WebRequest -Uri "http://127.0.0.1:4820/api/stats" -UseBasicParsing -TimeoutSec 5
        if ($root.StatusCode -eq 200 -and $api.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
        Start-Sleep -Seconds 2
    }
}

if ($ready) {
    Write-Ok "4820 is serving the dashboard again."
} else {
    Write-Warn "4820 did not answer HTTP 200 yet; check the app window."
}

Write-Step "Done"
