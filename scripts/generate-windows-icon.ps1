$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$sourcePath = Join-Path $PSScriptRoot "..\public\assets\rss_account_ledger_logo_only.png"
$outputPath = Join-Path $PSScriptRoot "..\public\assets\rss_account_ledger_icon.ico"
$sourcePath = [System.IO.Path]::GetFullPath($sourcePath)
$outputPath = [System.IO.Path]::GetFullPath($outputPath)

if (-not (Test-Path -LiteralPath $sourcePath)) {
  throw "RSS Account Ledger logo not found: $sourcePath"
}

$source = [System.Drawing.Image]::FromFile($sourcePath)
$bitmap = New-Object System.Drawing.Bitmap 256, 256
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$stream = New-Object System.IO.MemoryStream

try {
  $graphics.Clear([System.Drawing.Color]::Transparent)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $scale = [Math]::Min(256.0 / $source.Width, 256.0 / $source.Height)
  $width = [int][Math]::Round($source.Width * $scale)
  $height = [int][Math]::Round($source.Height * $scale)
  $x = [int]((256 - $width) / 2)
  $y = [int]((256 - $height) / 2)
  $graphics.DrawImage($source, $x, $y, $width, $height)

  $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngBytes = $stream.ToArray()

  $fileStream = [System.IO.File]::Create($outputPath)
  $writer = New-Object System.IO.BinaryWriter($fileStream)
  try {
    # ICO header and one 256x256 PNG-backed icon entry.
    $writer.Write([UInt16]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]1)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$pngBytes.Length)
    $writer.Write([UInt32]22)
    $writer.Write($pngBytes)
  } finally {
    $writer.Dispose()
    $fileStream.Dispose()
  }
} finally {
  $stream.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
  $source.Dispose()
}

Write-Host "Generated RSS Account Ledger Windows icon: $outputPath"
