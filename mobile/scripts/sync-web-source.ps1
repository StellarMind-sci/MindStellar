param(
  [string]$SourcePath = (Join-Path $PSScriptRoot '..\..\web\知星MindStellar-v1.0.html'),
  [string]$DestinationPath = (Join-Path $PSScriptRoot '..\src\index.html'),
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[A-Fa-f0-9]{64}$')]
  [string]$ExpectedSourceHash
)

$ErrorActionPreference = 'Stop'

$sourceResolved = [System.IO.Path]::GetFullPath($SourcePath)
$destinationResolved = [System.IO.Path]::GetFullPath($DestinationPath)
if (!(Test-Path -LiteralPath $sourceResolved -PathType Leaf)) { throw "网页源文件不存在：$sourceResolved" }
$actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $sourceResolved).Hash
if ($actualHash -ne $ExpectedSourceHash.ToUpperInvariant()) {
  throw "网页源文件哈希不匹配：实际 $actualHash，期望 $ExpectedSourceHash"
}
$sourceText = [System.IO.File]::ReadAllText($sourceResolved)
if (!$sourceText.Contains('<!-- MINDSTELLAR_WEB_V1 -->')) {
  throw '网页源文件缺少 MINDSTELLAR_WEB_V1 标记'
}

$mobileText = $sourceText
$mobileText = [regex]::Replace($mobileText, '(?is)<link[^>]+fonts\.googleapis\.com[^>]*>\s*', '')
$mobileText = [regex]::Replace($mobileText, '(?is)<link[^>]+fonts\.gstatic\.com[^>]*>\s*', '')
$mobileText = $mobileText.Replace(' https://fonts.googleapis.com', '').Replace(' https://fonts.gstatic.com', '')
$mobileText = $mobileText.Replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>', '')
$mobileText = [regex]::Replace($mobileText, '(?m)^\s*import \* as pdfjsLib from ''\./node_modules/pdfjs-dist/build/pdf\.mjs'';\s*\r?\n', '')
$mobileText = [regex]::Replace($mobileText, '(?m)^\s*pdfjsLib\.GlobalWorkerOptions\.workerSrc.*\r?\n', '')
$mobileText = [regex]::Replace($mobileText, '(?m)^\s*globalThis\.pdfjsLib = pdfjsLib;\s*\r?\n', '')
$bootstrap = @"
<script>
window.__mindstellarNativeBridgeReady=new Promise(resolve=>window.__mindstellarNativeBridgeResolve=resolve);
</script>
<!-- main.mjs exposes MindStellarNativeModuleReady and starts native storage. -->
<script type="module" src="./main.mjs"></script>
"@
$mobileText = $mobileText.Replace('</head>', $bootstrap + '</head>')

$destinationDirectory = Split-Path -Parent $destinationResolved
New-Item -ItemType Directory -Force -Path $destinationDirectory | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($destinationResolved, $mobileText, $utf8)

$sourceModules = Join-Path (Split-Path -Parent $sourceResolved) 'modules'
$destinationModules = Join-Path $destinationDirectory 'modules'
New-Item -ItemType Directory -Force -Path $destinationModules | Out-Null
Get-ChildItem -LiteralPath $sourceModules -Filter '*.mjs' -File | Copy-Item -Destination $destinationModules -Force

# The standalone knowledge page loads ESM and CSS by their original relative paths.
$publicRoot = Join-Path (Split-Path -Parent $destinationDirectory) 'public'
$publicModules = Join-Path $publicRoot 'modules'
New-Item -ItemType Directory -Force -Path $publicModules | Out-Null
Get-ChildItem -LiteralPath $sourceModules -File | Copy-Item -Destination $publicModules -Force
$sourceAssets = Join-Path (Split-Path -Parent $sourceResolved) 'assets'
$publicAssets = Join-Path $publicRoot 'assets'
New-Item -ItemType Directory -Force -Path $publicAssets | Out-Null
Get-ChildItem -LiteralPath $sourceAssets -Force -ErrorAction Stop | Copy-Item -Destination $publicAssets -Recurse -Force -ErrorAction Stop

$sourceScripts = Join-Path (Split-Path -Parent $sourceResolved) 'scripts'
$destinationScripts = Join-Path (Split-Path -Parent $destinationDirectory) 'public\scripts'
New-Item -ItemType Directory -Force -Path $destinationScripts | Out-Null
Get-ChildItem -LiteralPath $sourceScripts -Filter '*.js' -File | Copy-Item -Destination $destinationScripts -Force

# Official packages are installed from a separate catalog, not the main bundle.
$sourcePlugins = Join-Path (Split-Path -Parent $sourceResolved) 'plugins'
$destinationPlugins = Join-Path $publicRoot 'plugins'
New-Item -ItemType Directory -Force -Path $destinationPlugins | Out-Null
if (Test-Path -LiteralPath $sourcePlugins -PathType Container) {
  Get-ChildItem -LiteralPath $sourcePlugins -Filter '*.mindplugin' -File | Copy-Item -Destination $destinationPlugins -Force
}

# assets/vendor was already copied above with the complete assets tree.

$sourceKnowledge = Join-Path (Split-Path -Parent $sourceResolved) 'knowledge-base.html'
if (Test-Path -LiteralPath $sourceKnowledge -PathType Leaf) {
  $mobileKnowledge = [regex]::Replace([System.IO.File]::ReadAllText($sourceKnowledge), "location\.href='[^']*MindStellar-v1\.0\.html';", "location.href='index.html';")
  $destinationKnowledge = Join-Path (Split-Path -Parent $destinationDirectory) 'public\knowledge-base.html'
  [System.IO.File]::WriteAllText($destinationKnowledge, $mobileKnowledge, $utf8)
}

Write-Output "SYNC_OK"
Write-Output "SOURCE_HASH=$actualHash"
Write-Output "DESTINATION=$destinationResolved"
Write-Output "MODULES_COPIED=$((Get-ChildItem -LiteralPath $destinationModules -Filter '*.mjs' -File).Count)"
Write-Output "SCRIPTS_COPIED=$((Get-ChildItem -LiteralPath $destinationScripts -Filter '*.js' -File).Count)"
