# Starts CODE 4: serves the game to this computer only and opens it in its own Edge or Chrome window. Closes itself with the game.
param([switch]$NoBrowser, [int]$Seconds = 0)
$ErrorActionPreference = 'Stop'
$url = 'http://localhost:5190/'; $root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'game')); $save = Join-Path $env:LOCALAPPDATA 'CODE 4 Save'
Add-Type -AssemblyName System.Windows.Forms
function Show-Note($text) { [void][Windows.Forms.MessageBox]::Show($text, 'CODE 4', 'OK', 'Warning') }
function Find-Browser {
  foreach ($n in 'msedge.exe', 'chrome.exe') { foreach ($h in 'HKCU:', 'HKLM:') { $k = "$h\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n"; if (Test-Path $k) { $p = (Get-Item $k).GetValue(''); if ($p -and (Test-Path $p)) { return $p } } } }
}
function Open-Game {
  $b = Find-Browser
  if (-not $b) { Start-Process $url; return $null }
  Start-Process $b -PassThru -ArgumentList "--app=$url", "--user-data-dir=`"$save`"", '--no-first-run', '--no-default-browser-check', '--start-maximized', '--autoplay-policy=no-user-gesture-required'
}
function Test-Open {
  # the browser may hand over to another process of its own: look for our profile folder
  @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -Property CommandLine | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($save) }).Count -gt 0
}
if (-not (Test-Path (Join-Path $root 'index.html'))) { Show-Note 'ไม่พบไฟล์เกม กรุณาติดตั้งใหม่'; exit 1 }
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript'; '.css' = 'text/css'; '.webp' = 'image/webp'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.glb' = 'model/gltf-binary'; '.json' = 'application/json'; '.woff2' = 'font/woff2'; '.ogg' = 'audio/ogg' }
$web = New-Object Net.HttpListener; $web.Prefixes.Add($url)
try { $web.Start() } catch {
  # already running? then only open another window
  $page = ''; try { $c = New-Object Net.WebClient; $c.Encoding = [Text.Encoding]::UTF8; $page = $c.DownloadString($url) } catch { }
  if ($page -match '<title>CODE 4') { if (-not $NoBrowser) { [void](Open-Game) }; exit 0 }
  Show-Note "เปิดเกมไม่ได้ เพราะโปรแกรมอื่นใช้พอร์ต 5190 อยู่ กรุณาปิดโปรแกรมนั้นแล้วลองใหม่"; exit 1
}
$proc = $null; $t0 = [Diagnostics.Stopwatch]::StartNew(); $look = 0
if (-not $NoBrowser) { $proc = Open-Game }
$next = $web.GetContextAsync()
while ($true) {
  if ($next.Wait(400)) {
    $c = $next.Result; $next = $web.GetContextAsync(); $r = $c.Response
    try {
      $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'); if ($rel -eq '' -or $rel.EndsWith('/')) { $rel += 'index.html' }
      $f = [IO.Path]::GetFullPath((Join-Path $root $rel))
      if ($f.StartsWith($root + '\') -and [IO.File]::Exists($f)) {
        $t = $types[[IO.Path]::GetExtension($f).ToLower()]; if (-not $t) { $t = 'application/octet-stream' }
        $b = [IO.File]::ReadAllBytes($f); $r.ContentType = $t; $r.ContentLength64 = $b.Length; $r.Headers['Cache-Control'] = 'no-cache'
        if ($c.Request.HttpMethod -ne 'HEAD') { $r.OutputStream.Write($b, 0, $b.Length) }
      } else { $r.StatusCode = 404 }
    } catch { } finally { try { $r.Close() } catch { } }
  }
  elseif ($Seconds -and $t0.Elapsed.TotalSeconds -gt $Seconds) { break }
  elseif ($proc -and $proc.HasExited -and $t0.Elapsed.TotalSeconds -gt $look) { if (-not (Test-Open)) { break }; $look = $t0.Elapsed.TotalSeconds + 4 }
}
$web.Close()
