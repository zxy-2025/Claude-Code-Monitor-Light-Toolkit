# 构建 CodexZH 独立部署包（显式文件清单，排除备份/日志/测试目录）
param(
    [string]$OutFile = ""
)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$projectRoot = Split-Path -Parent $PSScriptRoot
$src = Join-Path $projectRoot "CodexZH"

if (-not (Test-Path -LiteralPath $src)) {
    throw "source folder not found: $src"
}

if ([string]::IsNullOrWhiteSpace($OutFile)) {
    $OutFile = "D:\20日常辅助应用\2010AI类\201013Codex\CodexZH-portable（汉化包）v5.zip"
}

if (Test-Path -LiteralPath $OutFile) {
    throw "target zip already exists: $OutFile"
}

$entries = @(
    "install.cmd",
    "install.ps1",
    "uninstall.cmd",
    "README.md",
    "app\Codex 中文.cmd",
    "app\CodexZH-Guard.mjs",
    "app\CodexZH-Start.cmd",
    "app\CodexZH-Start.vbs",
    "app\CodexZH-Watch.ps1",
    "app\Launch-CodexZH.ps1",
    "app\Open-CodexZH.ps1",
    "app\lockutil.mjs",
    "app\locale\apply.mjs",
    "app\locale\plugins.json",
    "app\locale\skills.json",
    "app\locale\skill-cards.tsv",
    "app\locale\skill-icons.json",
    "app\locale\icons\LICENSE-lucide.txt",
    "app\mock\cert.pem",
    "app\mock\CodexZH-Mock.cmd",
    "app\mock\daemon.mjs",
    "app\mock\health.mjs",
    "app\mock\key.pem",
    "app\mock\server.mjs",
    "app\mock\spki.mjs",
    "app\mock\spki.txt",
    "app\mock\startup.mjs"
)

# 技能图标 svg 由 scripts/gen-skill-icons.mjs 生成，数量会变，按目录收进来
$iconDir = Join-Path $src "app\locale\icons"
if (Test-Path -LiteralPath $iconDir) {
    Get-ChildItem -LiteralPath $iconDir -File -Filter "*.svg" |
        Sort-Object Name |
        ForEach-Object { $entries += "app\locale\icons\$($_.Name)" }
}

$missing = @()
foreach ($rel in $entries) {
    $p = Join-Path $src $rel
    if (-not (Test-Path -LiteralPath $p)) {
        $missing += $rel
    }
}
if ($missing.Count -gt 0) {
    throw ("missing files: " + ($missing -join ", "))
}

$parent = Split-Path -Parent $OutFile
if (-not (Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Path $parent | Out-Null
}

$zip = [System.IO.Compression.ZipFile]::Open($OutFile, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($rel in $entries) {
        $full = Join-Path $src $rel
        $name = $rel -replace "\\", "/"
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $full, $name, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
}
finally {
    $zip.Dispose()
}

$item = Get-Item -LiteralPath $OutFile
"created: $($item.FullName)"
"entries: $($entries.Count)"
"size: $($item.Length) bytes"
