$ErrorActionPreference = 'Stop'

$nativeDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$androidAppDir = Split-Path -Parent $nativeDir
$wwwDir = Join-Path $nativeDir "www"

Write-Output "1. Preparando archivos web en $wwwDir..."
if (Test-Path $wwwDir) { Remove-Item $wwwDir -Recurse -Force }
New-Item -ItemType Directory -Path $wwwDir -Force | Out-Null

Copy-Item (Join-Path $androidAppDir "index.html") $wwwDir -Force
Copy-Item (Join-Path $androidAppDir "android-ui.css") $wwwDir -Force
Copy-Item (Join-Path $androidAppDir "manifest.webmanifest") $wwwDir -Force
Copy-Item (Join-Path $androidAppDir "sw.js") $wwwDir -Force
Copy-Item (Join-Path $androidAppDir "assets") (Join-Path $wwwDir "assets") -Recurse -Force

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-Warning "Node.js / npm no está instalado en esta PC."
  Write-Output "Para obtener el .apk tienes dos opciones:"
  Write-Output "  A) Subir esta carpeta a GitHub y ejecutar el workflow 'github-workflow-build-apk.yml' (compila el APK gratis en la nube)."
  Write-Output "  B) Instalar Node.js LTS + Android Studio en esta PC y volver a ejecutar este script."
  exit 1
}

Push-Location $nativeDir
try {
  if (-not (Test-Path (Join-Path $nativeDir "node_modules"))) {
    npm install
  }
  if (-not (Test-Path (Join-Path $nativeDir "android"))) {
    npx cap add android
  }
  npx cap sync android
  Push-Location (Join-Path $nativeDir "android")
  .\gradlew.bat assembleDebug
  $apkPath = Join-Path $nativeDir "android\app\build\outputs\apk\debug\app-debug.apk"
  if (Test-Path $apkPath) {
    $destApk = Join-Path $androidAppDir "CIRCUITMINE-Turnos-Android.apk"
    Copy-Item $apkPath $destApk -Force
    Write-Output "APK generado en: $destApk"
  }
} finally {
  Pop-Location
}
