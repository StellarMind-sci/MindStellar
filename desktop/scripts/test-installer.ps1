param([ValidateSet('install','reinstall','uninstall')][string]$Phase='install')
$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$installPath=[IO.Path]::GetFullPath((Join-Path $projectRoot 'tmp/windows-install-qa'))
if(-not $installPath.StartsWith((Join-Path $projectRoot 'tmp')+[IO.Path]::DirectorySeparatorChar)){throw 'Unsafe installer test directory'}
$setup=Join-Path $projectRoot 'desktop/dist/windows-1.0.0/MindStellar-1.0.0-windows-x64-setup.exe'
$registered=@(Get-ChildItem HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall | ForEach-Object {Get-ItemProperty $_.PSPath} | Where-Object DisplayName -EQ '知星 MindStellar')
if($registered | Where-Object { $_.InstallLocation -and [IO.Path]::GetFullPath($_.InstallLocation).TrimEnd('\') -ne $installPath.TrimEnd('\') }){throw 'An existing user installation must not be replaced by QA'}
foreach($entry in $registered){
 $icon=($entry.DisplayIcon -replace ',\d+$','').Trim('"')
 if(-not $icon -or [IO.Path]::GetFullPath($icon) -ne (Join-Path $installPath 'MindStellar.exe')){throw 'Existing installation does not belong to this test'}
}
$markerFile=Join-Path $projectRoot 'tmp/windows-install-data-markers.json'
if($Phase -eq 'install'){
 $token=[Guid]::NewGuid().ToString()
 $markers=@('MindStellar','mindstellar-desktop' | ForEach-Object {
  $directory=Join-Path ([Environment]::GetFolderPath('ApplicationData')) $_
  New-Item -ItemType Directory -Force -Path $directory | Out-Null
  $file=Join-Path $directory ('.release-qa-'+$token)
  [IO.File]::WriteAllText($file,$token)
  @{path=$file;value=$token}
 })
 $markers | ConvertTo-Json | Set-Content -LiteralPath $markerFile
}else{$markers=@(Get-Content -LiteralPath $markerFile -Raw | ConvertFrom-Json)}
if($Phase -eq 'uninstall'){
 $uninstaller=Get-ChildItem -LiteralPath $installPath -Filter '*Uninstall*.exe' | Select-Object -First 1
 if(-not $uninstaller){throw 'Test uninstaller missing'}
 $process=Start-Process -FilePath $uninstaller.FullName -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
 if($process.ExitCode -ne 0){throw "Uninstall exited $($process.ExitCode)"}
 $limit=(Get-Date).AddSeconds(45)
 while((Test-Path (Join-Path $installPath 'MindStellar.exe')) -and (Get-Date) -lt $limit){Start-Sleep -Milliseconds 300}
 if(Test-Path (Join-Path $installPath 'MindStellar.exe')){throw 'Installed executable remains after uninstall'}
}else{
 if($Phase -eq 'install' -and (Test-Path $installPath)){throw 'Initial install directory already exists'}
 $process=Start-Process -FilePath $setup -ArgumentList @('/S',"/D=$installPath") -WindowStyle Hidden -Wait -PassThru
 if($process.ExitCode -ne 0){throw "Installer exited $($process.ExitCode)"}
 if(-not (Test-Path (Join-Path $installPath 'MindStellar.exe'))){throw 'Installed executable missing'}
}
foreach($marker in $markers){if([IO.File]::ReadAllText($marker.path) -ne $marker.value){throw 'User data marker changed'}}
if($Phase -eq 'uninstall'){foreach($marker in $markers){Remove-Item -LiteralPath $marker.path}}
Write-Output "$Phase passed: $installPath"
