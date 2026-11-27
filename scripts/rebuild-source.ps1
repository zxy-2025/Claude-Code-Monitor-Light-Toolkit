<#
  Rebuild the themed source checkout from scratch.

  Use this when `source/` was deleted or corrupted. It clones the official
  repository again, re-applies the theme patches, and rebuilds.

  Usage:
    powershell -ExecutionPolicy Bypass -File rebuild-source.ps1 [-Force]

  @author Son Nguyen <hoangson091104@gmail.com>
#>
param([switch]$Force)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

Assert-Tooling

if (Test-Path -LiteralPath $script:SourceDir) {
    if (-not $Force) {
        Write-Err "A source checkout already exists at $($script:SourceDir)."
        Write-Err "Re-run with -Force to delete and rebuild it."
        exit 1
    }
    Write-Step "Removing the existing checkout"
    [System.IO.Directory]::Delete((Resolve-Path -LiteralPath $script:SourceDir).Path, $true)
}

$forkFile = Join-Path $script:ToolRoot "fork-url.txt"
$forkUrl = ""
if (Test-Path -LiteralPath $forkFile) {
    $forkUrl = (Get-Content -LiteralPath $forkFile -Raw).Trim()
}

$usedFork = $false
if ($forkUrl) {
    Write-Step "Cloning the theme branch from your GitHub fork"
    Write-Info $forkUrl
    & git clone --branch feature/light-theme --single-branch $forkUrl $script:SourceDir
    if ($LASTEXITCODE -eq 0) {
        $usedFork = $true
        Write-Ok "Cloned the themed branch straight from GitHub."
    } else {
        Write-Warn "The fork branch could not be cloned; falling back to the official repository."
    }
}

if (-not $usedFork) {
    Write-Step "Cloning the official repository"
    & git clone "https://github.com/hoangsonww/Claude-Code-Agent-Monitor.git" $script:SourceDir
    if ($LASTEXITCODE -ne 0) {
        Write-Err "Clone failed."
        exit 1
    }
    Write-Ok "Cloned."
}

Push-Location $script:SourceDir
try {
    # A fresh clone has no committer identity, and the patch apply step needs one.
    & git config user.name "hoangson091104"
    & git config user.email "hoangson091104@gmail.com"

    if ($usedFork) {
        Write-Step "Using the fork's theme branch as-is"
        & git checkout feature/light-theme
    } else {
        Write-Step "Creating the theme branch"
        & git checkout -b feature/light-theme
        Write-Step "Applying the theme patches"
        $patchDir = Join-Path $script:ToolRoot "patches"
        $patches = Get-ChildItem -LiteralPath $patchDir -Filter "*.patch" | Sort-Object Name
        foreach ($patch in $patches) {
            & git am --keep-non-patch "$($patch.FullName)"
            if ($LASTEXITCODE -ne 0) {
                Write-Err "Could not apply $($patch.Name). Resolve the conflict and run 'git am --continue'."
                exit 1
            }
            Write-Ok "Applied $($patch.Name)"
        }
    }
} finally {
    Pop-Location
}

Write-Step "Re-applying the theme codemod"
Invoke-Native -Exe "node" -NativeArgs @("scripts/apply-chart-theme.cjs") -WorkingDir $script:SourceDir -Quiet | Out-Null
Invoke-Native -Exe "npx" -NativeArgs @("--yes", "prettier@3.8.1", "--write", "client/src", "client/tailwind.config.js", "scripts/apply-chart-theme.cjs") -WorkingDir $script:SourceDir -Quiet | Out-Null
Invoke-Native -Exe "node" -NativeArgs @("scripts/maintain-typescript-docs.ts", "--write", "client/src") -WorkingDir $script:SourceDir -Quiet | Out-Null
Write-Ok "Theme re-applied."

Write-Step "Installing client dependencies"
Invoke-Native -Exe "npm" -NativeArgs @("install", "--no-audit", "--no-fund") -WorkingDir (Join-Path $script:SourceDir "client") -Quiet | Out-Null

Write-Step "Building the dashboard"
$build = Invoke-Native -Exe "npm" -NativeArgs @("run", "build") -WorkingDir (Join-Path $script:SourceDir "client")
if ($build -ne 0) {
    Write-Err "Build failed. Nothing was deployed."
    exit 1
}
$distDir = Join-Path $script:SourceDir "client\dist"
Save-Cache -DistDir $distDir

Write-Step "Deploying into the installed dashboard"
Stop-MonitorApp
Copy-Tree -From $distDir -To $script:AppDist
Write-Ok "Deployed to $($script:AppDist)"
Start-MonitorApp

Write-Step "Done"
Write-Ok "The source checkout was rebuilt with the light theme."
exit 0
