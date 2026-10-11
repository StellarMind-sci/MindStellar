$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path $projectRoot '.toolchain'
$jdkRoot = Join-Path $toolRoot 'jdk21'
$sdkRoot = Join-Path $toolRoot 'android-sdk'
$jdk = Get-ChildItem -Directory -LiteralPath $jdkRoot | Select-Object -First 1
$sdkManager = Join-Path $toolRoot 'cmdline-tools-raw\cmdline-tools\bin\sdkmanager.bat'
if (-not $jdk -or -not (Test-Path -LiteralPath $sdkManager)) {
  throw '未找到项目内私有工具链。请按 README.md 安装 JDK 21 和 Android SDK 命令行工具。'
}
$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
Set-Location $projectRoot
& npm.cmd run cap:sync
& (Join-Path $projectRoot 'android\gradlew.bat') -p (Join-Path $projectRoot 'android') assembleDebug
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "APK: $projectRoot\android\app\build\outputs\apk\debug\app-debug.apk"
