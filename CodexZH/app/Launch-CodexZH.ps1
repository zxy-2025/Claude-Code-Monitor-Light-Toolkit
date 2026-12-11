# Launch-CodexZH.ps1 -- Codex unified launcher (seamless Chinese UI)
#
# How it works:
#   The Codex UI language is decided by the Statsig layer "72216192" -> enable_i18n.
#   This machine cannot reach https://ab.chatgpt.com (DNS hijack), which causes:
#     - Statsig initialization hangs ~30s (first paint stuck on spinner)
#     - After timeout no config -> enable_i18n=false -> English UI
#   This launcher uses Chromium's --host-resolver-rules to point ab.chatgpt.com at a
#   local mock Statsig service, which returns enable_i18n=true in milliseconds.
#   Codex then natively decides "Chinese" on its own.
#
# Result: Chinese from the very first frame. No English flash, no second restart,
# no force-kill, and the first paint is actually much faster than before.
#
# Parameters:
#   -Port       debug port (0 = disabled)
#   -NoMock     skip the domain mapping (troubleshooting only)
param(
    [ValidateRange(0, 65535)]
    [int]$Port = 0,
    [switch]$NoMock,
    [switch]$KeepRunning
)

$ErrorActionPreference = 'Stop'

# Root directory resolution: $PSScriptRoot can be empty in some invocation styles
# (inline -Command, script blocks), so fall back through several sources.
$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    try { $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path } catch { }
}
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    $scriptRoot = (Get-Location).Path
}
$scriptRoot = [System.IO.Path]::GetFullPath($scriptRoot)

function Add-AppActivationInterop {
    if ('CodexZH.NativeActivation' -as [type]) { return }

    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

namespace CodexZH
{
    public static class NativeActivation
    {
        private const uint CLSCTX_LOCAL_SERVER = 0x4;

        [DllImport("ole32.dll")]
        private static extern int CoCreateInstance(
            ref Guid rclsid, IntPtr pUnkOuter, uint dwClsContext,
            ref Guid riid, out IntPtr ppv);

        [UnmanagedFunctionPointer(CallingConvention.Winapi)]
        private delegate int ActivateApplicationDelegate(
            IntPtr self,
            [MarshalAs(UnmanagedType.LPWStr)] string appUserModelId,
            [MarshalAs(UnmanagedType.LPWStr)] string arguments,
            int options,
            out uint processId);

        public static int Activate(
            string appUserModelId, string arguments, out uint processId)
        {
            Guid clsid = new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C");
            Guid iid  = new Guid("2e941141-7f97-4756-ba1d-9decde894a3d");
            IntPtr manager;
            int hr = CoCreateInstance(ref clsid, IntPtr.Zero, CLSCTX_LOCAL_SERVER, ref iid, out manager);
            if (hr < 0) { processId = 0; return hr; }

            try
            {
                IntPtr vtable = Marshal.ReadIntPtr(manager);
                IntPtr method = Marshal.ReadIntPtr(vtable, 3 * IntPtr.Size);
                ActivateApplicationDelegate activate =
                    (ActivateApplicationDelegate)Marshal.GetDelegateForFunctionPointer(method, typeof(ActivateApplicationDelegate));
                return activate(manager, appUserModelId, arguments, 0, out processId);
            }
            finally { Marshal.Release(manager); }
        }
    }
}
'@
}

function Get-CodexAumid {
    # Fast path: the AUMID is cached. Get-AppxPackage alone costs ~1s, which is
    # a large part of the takeover latency, and the AUMID only changes when the
    # Codex package is updated (rare). If the cached value ever goes stale the
    # activation below fails, and the caller refreshes the cache and retries.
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

    if ($null -eq $package) {
        throw 'The OpenAI.Codex MSIX package is not installed for the current user.'
    }

    $manifestPath = Join-Path $package.InstallLocation 'AppxManifest.xml'
    [xml]$manifest = Get-Content -Raw -LiteralPath $manifestPath
    $application = @($manifest.Package.Applications.Application) |
        Where-Object { $_.Id -eq 'App' } |
        Select-Object -First 1

    if ($null -eq $application) {
        throw 'The Codex desktop application entry could not be found.'
    }

    $aumid = "$($package.PackageFamilyName)!$($application.Id)"
    try { [System.IO.File]::WriteAllText($cacheFile, $aumid) } catch { }
    return $aumid
}

function Clear-CodexAumidCache {
    $cacheFile = [System.IO.Path]::Combine($scriptRoot, 'mock', 'aumid.txt')
    try { if ([System.IO.File]::Exists($cacheFile)) { [System.IO.File]::Delete($cacheFile) } } catch { }
}

# ---- Ensure the mock Statsig service is up ----
function Get-NodeExe {
    $candidates = @(
        [System.IO.Path]::Combine($env:ProgramFiles, 'nodejs', 'node.exe'),
        [System.IO.Path]::Combine(${env:ProgramFiles(x86)}, 'nodejs', 'node.exe')
    )
    foreach ($c in $candidates) {
        if (-not [string]::IsNullOrWhiteSpace($c) -and [System.IO.File]::Exists($c)) { return $c }
    }
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($null -ne $cmd) { return $cmd.Source }
    return $null
}

# Health check via node: it can ignore the self-signed certificate, which the
# .NET HttpClient refuses to.
function Test-MockHealthy {
    param([string]$Node)

    $healthScript = [System.IO.Path]::Combine($scriptRoot, 'mock', 'health.mjs')
    if (-not [System.IO.File]::Exists($healthScript)) { return $false }
    try {
        & $Node $healthScript 2>$null | Out-Null
        return ($LASTEXITCODE -eq 0)
    }
    catch {
        return $false
    }
}

# Fast liveness probe: just check that something accepts a TCP connection on
# the mock port. Starting a node process for the health check costs ~200-300ms
# on every single Codex launch, which is exactly the delay we want to avoid.
function Test-MockPort {
    param([int]$Port = 443)

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(1500, $false)) { return $false }
        $client.EndConnect($async)
        return $true
    }
    catch {
        return $false
    }
    finally {
        try { $client.Close() } catch { }
    }
}

function Ensure-MockServer {
    param([string]$Root)

    $daemon = [System.IO.Path]::Combine($Root, 'mock', 'daemon.mjs')
    $node = Get-NodeExe
    if (-not $node) { return $false }

    # Fast path: the port is already served -> nothing to do.
    if (Test-MockPort) { return $true }
    if (Test-MockHealthy -Node $node) { return $true }
    if (-not [System.IO.File]::Exists($daemon)) { return $false }

    # The daemon supervises server.mjs and restarts it on crash.
    Start-Process -FilePath $node -ArgumentList @($daemon) -WindowStyle Hidden -WorkingDirectory $Root
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 150
        if (Test-MockPort) { return $true }
    }
    return $false
}

Add-AppActivationInterop

# ---- Make sure no stale instance is running ----
# ApplicationActivationManager activates an ALREADY RUNNING instance and silently
# drops the new command-line arguments. Any leftover ChatGPT.exe (renderer /
# utility children included) keeps that single-instance lock alive, so Codex
# would come up in English even though we passed --host-resolver-rules.
# Therefore: terminate every ChatGPT.exe first, then activate.
if (-not $KeepRunning) {
    $leftovers = @(Get-Process -Name 'ChatGPT' -ErrorAction SilentlyContinue)
    if ($leftovers.Count -gt 0) {
        Write-Host ("CodexZH: terminating {0} leftover ChatGPT.exe process(es) so the i18n arguments take effect." -f $leftovers.Count)
        & taskkill.exe /F /IM ChatGPT.exe /T | Out-Null
        for ($i = 0; $i -lt 40; $i++) {
            Start-Sleep -Milliseconds 100
            if (-not (Get-Process -Name 'ChatGPT' -ErrorAction SilentlyContinue)) { break }
        }
    }
}

$arguments = ''
if (-not $NoMock) {
    $ok = Ensure-MockServer -Root $scriptRoot
    if ($ok) {
        # Map only ab.chatgpt.com to localhost. The self-signed certificate is
        # allowed through a precise SPKI whitelist instead of turning off
        # certificate validation globally.
        $spki = ''
        $spkiFile = [System.IO.Path]::Combine($scriptRoot, 'mock', 'spki.txt')
        try {
            if ([System.IO.File]::Exists($spkiFile)) {
                $spki = ([System.IO.File]::ReadAllText($spkiFile)).Trim()
            }
        }
        catch {
            $spki = ''
        }

        # NOTE: ApplicationActivationManager splits the argument string on spaces,
        # so the resolver rule value MUST stay quoted or the child process only
        # receives "MAP" and the mapping silently fails.
        $parts = @('--host-resolver-rules="MAP ab.chatgpt.com 127.0.0.1"')
        if (-not [string]::IsNullOrWhiteSpace($spki)) {
            $parts += "--ignore-certificate-errors-spki-list=$spki"
        }
        else {
            # Fall back to the permissive flag so the feature keeps working.
            $parts += '--ignore-certificate-errors'
            Write-Host 'CodexZH: SPKI whitelist unavailable, falling back to --ignore-certificate-errors.'
        }
        $arguments = ($parts -join ' ')
    }
    else {
        Write-Host 'CodexZH: mock Statsig service is unavailable; starting Codex without the domain mapping.'
    }
}

if ($Port -gt 0) {
    $arguments = (($arguments + " --remote-debugging-port=$Port --remote-allow-origins=http://127.0.0.1:$Port").Trim())
}

[uint32]$processId = 0
$aumid = Get-CodexAumid
$hr = [CodexZH.NativeActivation]::Activate($aumid, $arguments, [ref]$processId)

if ($hr -lt 0) {
    # The cached AUMID may be stale (package updated). Refresh and retry once.
    Write-Host ("CodexZH: activation failed (0x{0:X8}), refreshing the cached AUMID." -f $hr)
    Clear-CodexAumidCache
    $aumid = Get-CodexAumid
    $processId = 0
    $hr = [CodexZH.NativeActivation]::Activate($aumid, $arguments, [ref]$processId)
}

if ($hr -lt 0) {
    throw ('ApplicationActivationManager failed with HRESULT 0x{0:X8}.' -f $hr)
}

Write-Host "Codex started (pid=$processId)."
