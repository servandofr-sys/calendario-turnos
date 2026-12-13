param(
  [int]$Port = 8090
)

$Root = $PSScriptRoot
if (-not $Root) { $Root = (Get-Location).Path }

$MimeTypes = @{
  '.html'        = 'text/html; charset=utf-8'
  '.htm'         = 'text/html; charset=utf-8'
  '.css'         = 'text/css; charset=utf-8'
  '.js'          = 'application/javascript; charset=utf-8'
  '.json'        = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.png'         = 'image/png'
  '.jpg'         = 'image/jpeg'
  '.svg'         = 'image/svg+xml'
  '.ico'         = 'image/x-icon'
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
$listener.Start()

$ips = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
  Where-Object { $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and $_.IPAddressToString -notlike '127.*' } |
  Select-Object -ExpandProperty IPAddressToString

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " CIRCUITMINE - Calendario de Turnos (Android / iOS)  " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "Local PC : http://localhost:$Port/" -ForegroundColor Green
foreach ($ip in $ips) {
  Write-Host "Celulares: http://${ip}:$Port/" -ForegroundColor Green
  Write-Host "  Android: http://${ip}:$Port/android-app/index.html" -ForegroundColor White
  Write-Host "  iPhone : http://${ip}:$Port/ios-app/index.html" -ForegroundColor White
}
Write-Host "Presiona Ctrl+C para detener el servidor." -ForegroundColor DarkGray

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
      $reqLine = $reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($reqLine)) { continue }
      while ($true) {
        $h = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($h)) { break }
      }

      $parts = $reqLine.Split(' ')
      $rawPath = if ($parts.Length -ge 2) { $parts[1] } else { '/' }
      $cleanPath = ($rawPath -split '\?')[0]
      if ($cleanPath -eq '/') { $cleanPath = '/index.html' }
      $rel = [System.Uri]::UnescapeDataString($cleanPath.TrimStart('/')).Replace('/', '\')
      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

      if (-not $fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
        $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $hdr = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain`r`nContent-Length: $($msg.Length)`r`nConnection: close`r`n`r`n"
        $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
        $stream.Write($hb, 0, $hb.Length)
        $stream.Write($msg, 0, $msg.Length)
      } else {
        $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
        $ctype = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
        $bytes = [System.IO.File]::ReadAllBytes($fullPath)
        $hdr = "HTTP/1.1 200 OK`r`nContent-Type: $ctype`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
        $stream.Write($hb, 0, $hb.Length)
        $stream.Write($bytes, 0, $bytes.Length)
      }
      $stream.Flush()
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
