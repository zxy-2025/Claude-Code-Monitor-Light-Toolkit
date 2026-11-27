<#
  Report the state of the light-theme toolkit: local branch, upstream version, installed version.

  @author Son Nguyen <hoangson091104@gmail.com>
#>
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Write-Step "Light theme toolkit status"

Write-Host "    Toolkit folder      : $($script:ToolRoot)"
Write-Host "    Source checkout     : $($script:SourceDir)"
Write-Host "    Cached build        : $(if (Test-Path -LiteralPath $script:CacheDir) { 'present' } else { 'missing' })"
Write-Host "    Installed dashboard : $(Get-InstalledVersion)"

if (Test-Path -LiteralPath $script:SourceDir) {
    $branch = (Invoke-Git @("rev-parse", "--abbrev-ref", "HEAD")).Output.Trim()
    $head = (Invoke-Git @("rev-parse", "--short", "HEAD")).Output.Trim()
    $log = (Invoke-Git @("log", "--oneline", "-3")).Output.Trim()
    Write-Host "    Theme branch        : $branch @ $head"
    Write-Host "    Recent commits      :"
    $log -split "`r?`n" | ForEach-Object { Write-Host "        $_" }

    $canonical = Get-CanonicalRemote
    $backup = Get-BackupRemote
    Write-Host "    Canonical remote    : $(if ($canonical) { $canonical } else { "none" })"
    Write-Host "    Backup remote       : $(if ($backup) { $backup } else { "none" })"

    if (-not $canonical) { $canonical = "origin" }
    $fetch = Invoke-Git @("fetch", $canonical, "--tags", "--prune")
    if ($fetch.Code -eq 0) {
        $upstream = (Invoke-Git @("rev-parse", "--short", "$canonical/master")).Output.Trim()
        $tags = (Invoke-Git @("tag", "--sort=-v:refname")).Output -split "`r?`n" | Where-Object { $_ -ne "" } | Select-Object -First 3
        Write-Host "    Upstream master     : $upstream"
        Write-Host "    Latest release tags : $($tags -join ", ")"
    } else {
        Write-Host "    Upstream master     : (offline - could not reach GitHub)"
    }
}

Write-Host ""
exit 0
