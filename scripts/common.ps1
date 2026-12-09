# Shared helpers for the Claude Code Monitor light-theme toolkit.
# @author Son Nguyen <hoangson091104@gmail.com>

$ErrorActionPreference = "Stop"

$script:ToolRoot = Split-Path -Parent $PSScriptRoot
$script:SourceDir = Join-Path $script:ToolRoot "source"
$script:CacheDir = Join-Path $script:ToolRoot "cached-dist"
$script:AppRoot = Join-Path $env:LOCALAPPDATA "Programs\Claude Code Monitor"
$script:AppExe = Join-Path $script:AppRoot "Claude Code Monitor.exe"
$script:AppMain = Join-Path $script:AppRoot "resources\app"
$script:AppDist = Join-Path $script:AppMain "client\dist"
$script:AppPackage = Join-Path $script:AppRoot "resources\app\package.json"

function Write-Step { param([string]$Message) Write-Host "`n==> $Message" -ForegroundColor Cyan }
function Write-Ok { param([string]$Message) Write-Host "    [OK] $Message" -ForegroundColor Green }
function Write-Info { param([string]$Message) Write-Host "    $Message" -ForegroundColor Gray }
function Write-Warn { param([string]$Message) Write-Host "    [!] $Message" -ForegroundColor Yellow }
function Write-Err { param([string]$Message) Write-Host "    [X] $Message" -ForegroundColor Red }

function Assert-Tooling {
    foreach ($tool in @("git", "node", "npm")) {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
            Write-Err "Missing required tool: $tool"
            exit 1
        }
    }
    if (-not (Test-Path -LiteralPath $script:SourceDir)) {
        Write-Err "Source checkout not found: $($script:SourceDir)"
        exit 1
    }
}

function Stop-MonitorApp {
    $running = Get-Process -Name "Claude Code Monitor" -ErrorAction SilentlyContinue
    if ($running) {
        $running | Stop-Process -Force
        Start-Sleep -Seconds 3
        Write-Info "Stopped the running dashboard."
    }
}

function Start-MonitorApp {
    if (-not (Test-Path -LiteralPath $script:AppExe)) {
        Write-Warn "Dashboard executable not found: $($script:AppExe)"
        return
    }
    Start-Process -FilePath $script:AppExe -WindowStyle Normal
    Start-Sleep -Seconds 8
    Write-Ok "Dashboard restarted."
}

function Get-InstalledVersion {
    if (Test-Path -LiteralPath $script:AppPackage) {
        try {
            return (Get-Content -LiteralPath $script:AppPackage -Raw | ConvertFrom-Json).version
        } catch {
            return "unknown"
        }
    }
    return "not installed"
}

function Invoke-Native {
    param([string]$Exe, [string[]]$NativeArgs, [string]$WorkingDir, [switch]$Quiet)
    Push-Location $WorkingDir
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        # Merge stderr into stdout and flatten to plain strings so the console does not
        # render harmless tool warnings as red error blocks.
        $output = & $Exe @NativeArgs 2>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { [string]$_ }
        }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
        Pop-Location
    }
    # Show the command output without letting it leak into this function's return value.
    if (-not $Quiet) { $output | Out-Host }
    return $code
}

function Copy-Tree {
    param([string]$From, [string]$To)
    if (-not (Test-Path -LiteralPath $From)) { throw "Source folder missing: $From" }
    New-Item -ItemType Directory -Force -Path $To | Out-Null
    & robocopy $From $To /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
    $code = $LASTEXITCODE
    if ($code -ge 8) { throw "robocopy failed with exit code $code" }
}

function Save-Cache {
    param([string]$DistDir)
    Copy-Tree -From $DistDir -To $script:CacheDir
    Write-Ok "Cached this build for offline restore."
}

<#
  Record which theme commit is currently deployed, so the toolkit repository can track it.

  .PARAMETER Note
  Short description of what produced this state.
#>
function Write-SourceState {
    param([string]$Note)
    $branch = ""
    $commit = ""
    if (Test-Path -LiteralPath $script:SourceDir) {
        $branch = (Invoke-Git @("rev-parse", "--abbrev-ref", "HEAD")).Output.Trim()
        $commit = (Invoke-Git @("rev-parse", "--short", "HEAD")).Output.Trim()
    }
    $lines = @(
        "# Theme state of the deployed dashboard.",
        "# Generated automatically by the toolkit scripts.",
        "",
        "branch  : $branch",
        "commit  : $commit",
        "note    : $Note",
        "updated : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    )
    Set-Content -LiteralPath (Join-Path $script:ToolRoot "source-state.txt") -Value $lines -Encoding UTF8
}

<#
  Name the remote that tracks the canonical upstream repository.

  In the fork workflow "upstream" points at hoangsonww/Claude-Code-Agent-Monitor
  and "origin" points at the personal fork. Older checkouts only have "origin",
  so fall back to it.

  .OUTPUT
  The remote name, or $null when no remote is configured.
#>
function Get-CanonicalRemote {
    $remotes = (Invoke-Git @("remote")).Output -split "?
" | Where-Object { $_ -ne "" }
    if ($remotes -contains "upstream") { return "upstream" }
    if ($remotes -contains "origin") { return "origin" }
    return $null
}

<#
  Name the remote that receives the theme branch as a backup.

  .OUTPUT
  The remote name, or $null when there is nowhere to push.
#>
function Get-BackupRemote {
    $remotes = (Invoke-Git @("remote")).Output -split "?
" | Where-Object { $_ -ne "" }
    if ($remotes -contains "origin") { return "origin" }
    return $null
}

function Invoke-Git {
    param([string[]]$GitArgs)
    Push-Location $script:SourceDir
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & git @GitArgs 2>&1
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
        Pop-Location
    }
    return [pscustomobject]@{ Code = $code; Output = ($output | Out-String) }
}
