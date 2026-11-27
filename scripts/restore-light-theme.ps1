<#
  Restore the cached light-theme build into the installed dashboard without touching the network.

  Use this after installing a new upstream release when you only want the light theme back
  right now, or when the update script could not rebuild.

  @author Son Nguyen <hoangson091104@gmail.com>
#>
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Write-Step "Restoring the cached light-theme build"
if (-not (Test-Path -LiteralPath $script:CacheDir)) {
    Write-Err "No cached build found at $($script:CacheDir)."
    Write-Err "Run 1-更新并恢复浅色主题.bat once to create it."
    exit 1
}
$index = Join-Path $script:CacheDir "index.html"
if (-not (Test-Path -LiteralPath $index)) {
    Write-Err "The cached build is incomplete (missing index.html)."
    exit 1
}

Stop-MonitorApp
try {
    Copy-Tree -From $script:CacheDir -To $script:AppDist
} catch {
    Write-Err "Deploy failed: $_"
    exit 1
}
Write-Ok "Restored into $($script:AppDist)"

Start-MonitorApp

Write-SourceState -Note "restored from the cached build"

Write-Step "Done"
Write-Ok "Installed version: $(Get-InstalledVersion)"
Write-Info "This build comes from the cached folder, so it may be one release behind."
Write-Info "Run 1-更新并恢复浅色主题.bat to rebuild against the newest release."
exit 0

