$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$sharedDir = Join-Path $rootDir "shared"
$androidDir = Join-Path $rootDir "android-app"
$iosDir = Join-Path $rootDir "ios-app"

function Sync-Assets([string]$targetAppDir) {
  $assetsDir = Join-Path $targetAppDir "assets"
  $iconsDir = Join-Path $assetsDir "icons"
  if (-not (Test-Path $iconsDir)) {
    New-Item -ItemType Directory -Path $iconsDir -Force | Out-Null
  }
  Copy-Item (Join-Path $sharedDir "theme-circuitmine.css") $assetsDir -Force
  Copy-Item (Join-Path $sharedDir "holidays-mx.js") $assetsDir -Force
  Copy-Item (Join-Path $sharedDir "shift-engine.js") $assetsDir -Force
  Copy-Item (Join-Path $sharedDir "calendar-app.js") $assetsDir -Force
  Copy-Item (Join-Path $sharedDir "icons\*") $iconsDir -Force
}

function Build-PortableHtml([string]$appDir, [string]$platformCssName, [string]$iconFileName, [string]$outFileName) {
  $htmlPath = Join-Path $appDir "index.html"
  $html = [System.IO.File]::ReadAllText($htmlPath, [System.Text.Encoding]::UTF8)

  $themeCss = [System.IO.File]::ReadAllText((Join-Path $sharedDir "theme-circuitmine.css"), [System.Text.Encoding]::UTF8)
  $platCss = [System.IO.File]::ReadAllText((Join-Path $appDir $platformCssName), [System.Text.Encoding]::UTF8)
  $holidaysJs = [System.IO.File]::ReadAllText((Join-Path $sharedDir "holidays-mx.js"), [System.Text.Encoding]::UTF8)
  $engineJs = [System.IO.File]::ReadAllText((Join-Path $sharedDir "shift-engine.js"), [System.Text.Encoding]::UTF8)
  $appJs = [System.IO.File]::ReadAllText((Join-Path $sharedDir "calendar-app.js"), [System.Text.Encoding]::UTF8)

  $iconBytes = [System.IO.File]::ReadAllBytes((Join-Path $sharedDir "icons\$iconFileName"))
  $iconB64 = "data:image/png;base64," + [Convert]::ToBase64String($iconBytes)

  # Replace icon URLs with inline base64
  $html = $html -replace '\./assets/icons/icon-192\.png', $iconB64
  $html = $html -replace '\./assets/icons/icon-180\.png', $iconB64

  # Remove external manifest link (not valid from file://)
  $html = $html -replace '<link rel="manifest" href="\./manifest\.webmanifest" />\r?\n?', ''

  # Inline CSS
  $combinedCss = "<style>`n$themeCss`n$platCss`n</style>"
  $cssPattern = '<link rel="stylesheet" href="\./assets/theme-circuitmine\.css" />\r?\n\s*<link rel="stylesheet" href="\./' + [regex]::Escape($platformCssName) + '" />'
  $html = [regex]::Replace($html, $cssPattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $combinedCss })

  # Inline JS
  $combinedJs = "<script>`n$holidaysJs`n</script>`n<script>`n$engineJs`n</script>`n<script>`n$appJs`n</script>"
  $jsPattern = '<script src="\./assets/holidays-mx\.js"></script>\r?\n\s*<script src="\./assets/shift-engine\.js"></script>\r?\n\s*<script src="\./assets/calendar-app\.js"></script>'
  $html = [regex]::Replace($html, $jsPattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $combinedJs })

  $outPath = Join-Path $appDir $outFileName
  [System.IO.File]::WriteAllText($outPath, $html, [System.Text.UTF8Encoding]::new($false))
  Write-Output "Built portable HTML: $outPath ($((Get-Item $outPath).Length) bytes)"
}

Write-Output "Sincronizando assets compartidos en android-app y ios-app..."
Sync-Assets $androidDir
Sync-Assets $iosDir

Write-Output "Generando versiones portables de un solo archivo..."
Build-PortableHtml $androidDir "android-ui.css" "icon-192.png" "CalendarioTurnos-Android.html"
Build-PortableHtml $iosDir "ios-ui.css" "icon-180.png" "CalendarioTurnos-iOS.html"

Write-Output "Listo."
