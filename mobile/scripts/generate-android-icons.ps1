$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$project = Split-Path -Parent $PSScriptRoot
$resources = Join-Path $project 'android/app/src/main/res'
$source = [System.Drawing.Image]::FromFile((Join-Path $project 'public/assets/brand/mindstellar-logo-transparent.png'))
function Write-Icon([string]$path, [int]$size, [double]$scale, [bool]$transparent) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.Clear($(if($transparent){[System.Drawing.Color]::Transparent}else{[System.Drawing.ColorTranslator]::FromHtml('#F7F6EF')}))
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $side = [int]($size * $scale)
    $offset = [int](($size - $side) / 2)
    $graphics.DrawImage($source, $offset, $offset, $side, $side)
    $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $graphics.Dispose(); $bitmap.Dispose() }
}
try {
  foreach ($entry in @(@('mdpi',48,108),@('hdpi',72,162),@('xhdpi',96,216),@('xxhdpi',144,324),@('xxxhdpi',192,432))) {
    $folder=Join-Path $resources ('mipmap-'+$entry[0])
    Write-Icon (Join-Path $folder 'ic_launcher.png') $entry[1] .84 $false
    Write-Icon (Join-Path $folder 'ic_launcher_round.png') $entry[1] .76 $false
    Write-Icon (Join-Path $folder 'ic_launcher_foreground.png') $entry[2] .60 $true
  }
  # Preserve resource qualifiers while replacing Capacitor's placeholder artwork.
  foreach ($file in Get-ChildItem -LiteralPath $resources -Filter 'splash.png' -Recurse -File) {
    $old=[System.Drawing.Image]::FromFile($file.FullName);$width=$old.Width;$height=$old.Height;$old.Dispose()
    $bitmap=New-Object System.Drawing.Bitmap($width,$height);$graphics=[System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#F7F6EF'))
      $graphics.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $side=[int]([Math]::Min($width,$height)*.30)
      $graphics.DrawImage($source,[int](($width-$side)/2),[int](($height-$side)/2),$side,$side)
      $bitmap.Save($file.FullName,[System.Drawing.Imaging.ImageFormat]::Png)
    } finally {$graphics.Dispose();$bitmap.Dispose()}
  }
} finally {$source.Dispose()}
