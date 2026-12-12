param([string]$NodeExe=(Get-Command node -ErrorAction Stop).Source,[string]$Nsis,[string]$NodeLicense)
$ErrorActionPreference='Stop'
$web=Split-Path -Parent $PSScriptRoot
$stage=Join-Path (Split-Path -Parent $web) 'tmp/flow-component-build'
$out=Join-Path $web 'downloads/MindStellar-Flow-Setup.exe'
New-Item -ItemType Directory -Force -Path $stage | Out-Null
$framework=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$compiler=Join-Path $framework 'csc.exe'
& $compiler /nologo /target:exe /optimize+ /define:COMPONENT "/out:$stage/MindStellar-flow.exe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "/reference:$framework/WPF/UIAutomationClient.dll" "/reference:$framework/WPF/UIAutomationTypes.dll" "/reference:$framework/WPF/WindowsBase.dll" (Join-Path $web 'server/flow-monitor.cs')
if($LASTEXITCODE){throw 'Could not compile the monitoring process'}
& $compiler /nologo /target:winexe /optimize+ "/out:$stage/FlowLauncher.exe" (Join-Path $web 'server/flow-launcher.cs')
if($LASTEXITCODE){throw 'Could not compile the per-user launcher'}
$esbuild=Join-Path $web 'node_modules/@esbuild/win32-x64/esbuild.exe'
& $esbuild (Join-Path $web 'server/flow-component-service.mjs') --bundle --platform=node --format=esm "--outfile=$stage/flow-component.mjs"
if($LASTEXITCODE){throw 'Could not bundle the component service'}
Copy-Item -LiteralPath $NodeExe -Destination (Join-Path $stage 'node.exe') -Force
if($NodeLicense){
 Copy-Item -LiteralPath $NodeLicense -Destination (Join-Path $stage 'Node-LICENSE.rtf') -Force
}else{
 $version=& $NodeExe --version
 $msi=Join-Path (Split-Path $NodeExe -Parent) "node-$version-x64.msi"
 $installer=New-Object -ComObject WindowsInstaller.Installer
 $db=$installer.OpenDatabase($msi,0)
 $query=$db.OpenView('SELECT * FROM Control')
 $query.Execute()
 $license=$null
 while($row=$query.Fetch()){if($row.StringData(3) -eq 'ScrollableText'){$license=$row.StringData(10);break}}
 if(!$license){throw 'Supply the license shipped with this Node runtime'}
 [IO.File]::WriteAllText((Join-Path $stage 'Node-LICENSE.rtf'),$license)
}
if(!$Nsis){
 $tool=Get-Command makensis -ErrorAction SilentlyContinue
 if($tool){$Nsis=$tool.Source}
 else{$Nsis=(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'electron-builder/Cache') -Recurse -Filter makensis.exe | Select-Object -First 1).FullName}
}
& $Nsis /INPUTCHARSET UTF8 "/DSTAGE=$stage" "/DOUTPUT=$out" (Join-Path $PSScriptRoot 'flow-component.nsi')
if($LASTEXITCODE){throw 'Could not create the Windows component installer'}
Get-Item $out | Select-Object FullName,Length
