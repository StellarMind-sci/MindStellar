$ErrorActionPreference = 'Stop'
$webRoot = $PSScriptRoot
$nodeCommand = (Get-Command node.exe -ErrorAction Stop).Source
$entry = Join-Path $webRoot 'server\main.mjs'
$logRoot = Join-Path $env:LOCALAPPDATA 'MindStellarWeb'
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
$port = if ($env:MINDSTELLAR_PORT) { [int]$env:MINDSTELLAR_PORT } else { 18765 }
$url = "http://127.0.0.1:$port/"
try {
 $health = Invoke-RestMethod -Uri ($url + 'api/health') -TimeoutSec 2
 if ($health.app -eq 'mindstellar-web') { Start-Process -FilePath $url; exit }
 throw '此端口由其他服务占用。'
} catch {
 if ($_.Exception.Message -eq '此端口由其他服务占用。') { throw }
}
Start-Process -FilePath $nodeCommand -ArgumentList @('"' + $entry + '"') -WorkingDirectory $webRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logRoot 'server.log') -RedirectStandardError (Join-Path $logRoot 'server-error.log')
for ($attempt=0; $attempt -lt 30; $attempt++) {
 Start-Sleep -Milliseconds 500
 try {
  $health = Invoke-RestMethod -Uri ($url + 'api/health') -TimeoutSec 1
  if ($health.app -eq 'mindstellar-web') { Start-Process -FilePath $url; exit }
 } catch {}
}
throw "服务启动失败。请查看 $logRoot\server-error.log"

