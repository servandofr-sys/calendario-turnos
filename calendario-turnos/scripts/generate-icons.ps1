param(
  [string]$OutDir = ""
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

if (-not $OutDir) {
  $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
  $OutDir = Join-Path (Split-Path -Parent $scriptDir) "shared\icons"
}

if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  if ($d -le 0) {
    $path.AddRectangle((New-Object System.Drawing.RectangleF($x, $y, $w, $h)))
    return $path
  }
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-TopRoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddLine($x + $w, $y + $h, $x, $y + $h)
  $path.CloseFigure()
  return $path
}

function Draw-AppIcon([int]$Size, [bool]$Maskable, [string]$DestPath) {
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  # Full-bleed background (#1d232c -> #171c24)
  $bgRect = New-Object System.Drawing.RectangleF(0, 0, $Size, $Size)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $bgRect,
    [System.Drawing.Color]::FromArgb(255, 40, 48, 60),
    [System.Drawing.Color]::FromArgb(255, 23, 28, 36),
    45.0
  )
  $g.FillRectangle($bgBrush, $bgRect)

  # Subtle radial/copper accent glow at top
  $glowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, 217, 138, 95))
  $g.FillEllipse($glowBrush, [float]($Size * 0.1), [float](-$Size * 0.25), [float]($Size * 0.8), [float]($Size * 0.6))

  # Safe padding: maskable uses 22% margin, regular uses 12%
  $padRatio = if ($Maskable) { 0.21 } else { 0.125 }
  $pad = $Size * $padRatio
  $cardW = $Size - ($pad * 2)
  $cardH = $cardW * 0.94
  $cardX = $pad
  $cardY = ($Size - $cardH) / 2.0 + ($Size * 0.02)
  $cardR = $cardW * 0.12

  # Card base (#28303c) + border (#434f61)
  $cardPath = New-RoundedRectPath $cardX $cardY $cardW $cardH $cardR
  $cardBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 40, 48, 60))
  $cardPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 67, 79, 97), [Math]::Max(2.0, $Size * 0.018))
  $g.FillPath($cardBrush, $cardPath)
  $g.DrawPath($cardPen, $cardPath)

  # Copper header (#ebb693 -> #b6683e)
  $hdrH = $cardH * 0.26
  $hdrRect = New-Object System.Drawing.RectangleF($cardX, $cardY, $cardW, $hdrH)
  $hdrPath = New-TopRoundedRectPath $cardX $cardY $cardW $hdrH $cardR
  $hdrBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $hdrRect,
    [System.Drawing.Color]::FromArgb(255, 235, 182, 147),
    [System.Drawing.Color]::FromArgb(255, 182, 104, 62),
    25.0
  )
  $g.FillPath($hdrBrush, $hdrPath)

  # Calendar rings
  $ringW = $cardW * 0.075
  $ringH = $cardH * 0.14
  $ringY = $cardY - ($ringH * 0.45)
  $ringBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 241, 245, 249))
  $ring1 = New-RoundedRectPath ($cardX + $cardW * 0.22) $ringY $ringW $ringH ($ringW * 0.45)
  $ring2 = New-RoundedRectPath ($cardX + $cardW * 0.705) $ringY $ringW $ringH ($ringW * 0.45)
  $g.FillPath($ringBrush, $ring1)
  $g.FillPath($ringBrush, $ring2)

  # Header title inside copper band ("TURNOS" or "MX")
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center

  $hdrFontSize = [Math]::Max(8.0, $cardW * 0.095)
  $hdrFont = New-Object System.Drawing.Font("Segoe UI", $hdrFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $hdrTextBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 23, 28, 36))
  $g.DrawString("CIRCUITMINE", $hdrFont, $hdrTextBrush, (New-Object System.Drawing.RectangleF($cardX, ($cardY + ($hdrH * 0.12)), $cardW, ($hdrH * 0.88))), $sf)

  # Three shift tiles: A (Cyan), B (Copper), C (Green)
  $innerPad = $cardW * 0.08
  $gap = $cardW * 0.045
  $tileW = ($cardW - ($innerPad * 2) - ($gap * 2)) / 3.0
  $tileH = $tileW
  $tileY = $cardY + $hdrH + ($cardH * 0.09)
  $tileR = $tileW * 0.22
  $tileStroke = [Math]::Max(1.5, $Size * 0.011)

  $tiles = @(
    @{ Label = "A"; Fill = [System.Drawing.Color]::FromArgb(56, 46, 174, 230); Stroke = [System.Drawing.Color]::FromArgb(255, 46, 174, 230); Text = [System.Drawing.Color]::FromArgb(255, 125, 211, 252) },
    @{ Label = "B"; Fill = [System.Drawing.Color]::FromArgb(62, 217, 138, 95); Stroke = [System.Drawing.Color]::FromArgb(255, 217, 138, 95); Text = [System.Drawing.Color]::FromArgb(255, 235, 182, 147) },
    @{ Label = "C"; Fill = [System.Drawing.Color]::FromArgb(56, 34, 197, 94);  Stroke = [System.Drawing.Color]::FromArgb(255, 34, 197, 94);  Text = [System.Drawing.Color]::FromArgb(255, 134, 239, 172) }
  )

  $tileFontSize = [Math]::Max(10.0, $tileW * 0.52)
  $tileFont = New-Object System.Drawing.Font("Segoe UI", $tileFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

  for ($i = 0; $i -lt 3; $i++) {
    $t = $tiles[$i]
    $tx = $cardX + $innerPad + ($i * ($tileW + $gap))
    $tp = New-RoundedRectPath $tx $tileY $tileW $tileH $tileR
    $tb = New-Object System.Drawing.SolidBrush($t.Fill)
    $tpen = New-Object System.Drawing.Pen($t.Stroke, $tileStroke)
    $ttext = New-Object System.Drawing.SolidBrush($t.Text)
    $g.FillPath($tb, $tp)
    $g.DrawPath($tpen, $tp)
    $g.DrawString($t.Label, $tileFont, $ttext, (New-Object System.Drawing.RectangleF($tx, ($tileY + ($tileH * 0.04)), $tileW, $tileH)), $sf)
    $tp.Dispose(); $tb.Dispose(); $tpen.Dispose(); $ttext.Dispose()
  }

  # Bottom bar: 7 - 7 MX
  $botY = $tileY + $tileH + ($cardH * 0.08)
  $botH = ($cardY + $cardH) - $botY - ($cardH * 0.08)
  $botW = $cardW - ($innerPad * 2)
  $botX = $cardX + $innerPad
  $botPath = New-RoundedRectPath $botX $botY $botW $botH ($botH * 0.24)
  $botBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 23, 28, 36))
  $botPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 67, 79, 97), [Math]::Max(1.0, $Size * 0.008))
  $g.FillPath($botBrush, $botPath)
  $g.DrawPath($botPen, $botPath)

  $botFontSize = [Math]::Max(8.0, $botH * 0.45)
  $botFont = New-Object System.Drawing.Font("Segoe UI", $botFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $botTextBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 241, 245, 249))
  $g.DrawString("7-7  MX", $botFont, $botTextBrush, (New-Object System.Drawing.RectangleF($botX, $botY, $botW, $botH)), $sf)

  $bmp.Save($DestPath, [System.Drawing.Imaging.ImageFormat]::Png)

  # Cleanup
  $botFont.Dispose(); $botTextBrush.Dispose(); $botPath.Dispose(); $botBrush.Dispose(); $botPen.Dispose()
  $tileFont.Dispose(); $hdrFont.Dispose(); $hdrTextBrush.Dispose(); $sf.Dispose()
  $ring1.Dispose(); $ring2.Dispose(); $ringBrush.Dispose()
  $hdrPath.Dispose(); $hdrBrush.Dispose()
  $cardPath.Dispose(); $cardBrush.Dispose(); $cardPen.Dispose()
  $glowBrush.Dispose(); $bgBrush.Dispose()
  $g.Dispose(); $bmp.Dispose()
}

Draw-AppIcon 180 $false (Join-Path $OutDir "icon-180.png")
Draw-AppIcon 192 $false (Join-Path $OutDir "icon-192.png")
Draw-AppIcon 512 $false (Join-Path $OutDir "icon-512.png")
Draw-AppIcon 512 $true  (Join-Path $OutDir "icon-maskable-512.png")

Write-Output "Generated icons in $OutDir"
Get-ChildItem $OutDir -Filter "*.png" | ForEach-Object {
  $img = [System.Drawing.Image]::FromFile($_.FullName)
  Write-Output "$($_.Name): $($img.Width)x$($img.Height) ($($_.Length) bytes)"
  $img.Dispose()
}
