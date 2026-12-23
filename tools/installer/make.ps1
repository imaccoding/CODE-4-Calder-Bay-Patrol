# Packs the built game into release\CODE 4 Setup.zip. Run "npm run build" first.
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$here = $PSScriptRoot; $proj = [IO.Path]::GetFullPath("$here\..\.."); $dist = "$proj\dist"; $out = "$proj\release"; if (-not (Test-Path "$dist\index.html")) { throw 'run npm run build first' }
$version = (Get-Content "$proj\package.json" -Raw | ConvertFrom-Json).version; [void](New-Item -ItemType Directory -Force $out)
$tmp = "$out\game.zip"; $final = "$out\CODE 4 Setup.zip"; foreach ($f in $tmp, $final) { if (Test-Path $f) { Remove-Item -LiteralPath $f -Force } }
$bom = New-Object Text.UTF8Encoding $true
function Add-Bytes($z, $name, $bytes, $level = 'Optimal') { $e = $z.CreateEntry($name, [IO.Compression.CompressionLevel]$level); $s = $e.Open(); $s.Write($bytes, 0, $bytes.Length); $s.Dispose() }
# Windows PowerShell needs a byte order mark to read Thai text
function Read-Script($f) { $t = [IO.File]::ReadAllText($f).Replace('@VERSION@', $version).Replace("`r`n", "`n").Replace("`n", "`r`n"); $bom.GetPreamble() + $bom.GetBytes($t) }
$z = [IO.Compression.ZipFile]::Open($tmp, 'Create')
try {
  foreach ($f in [IO.Directory]::GetFiles($dist, '*', 'AllDirectories')) { $lv = if ($f -match '\.(ogg|webp|png|jpg|woff2)$') { 'NoCompression' } else { 'Optimal' }; Add-Bytes $z ('game/' + $f.Substring($dist.Length + 1).Replace('\', '/')) ([IO.File]::ReadAllBytes($f)) $lv }
  foreach ($n in 'play.ps1', 'uninstall.ps1') { Add-Bytes $z $n (Read-Script "$here\$n") }
  Add-Bytes $z 'code4.ico' ([IO.File]::ReadAllBytes("$here\code4.ico")); Add-Bytes $z 'CREDITS.md' ([IO.File]::ReadAllBytes("$proj\CREDITS.md"))
} finally { $z.Dispose() }
$z = [IO.Compression.ZipFile]::Open($final, 'Create')
try {
  Add-Bytes $z 'CODE 4 Setup/Install CODE 4.cmd' ([IO.File]::ReadAllBytes("$here\Install CODE 4.cmd")); Add-Bytes $z 'CODE 4 Setup/Read me first.txt' (Read-Script "$here\readme.txt"); Add-Bytes $z 'CODE 4 Setup/CREDITS.md' ([IO.File]::ReadAllBytes("$proj\CREDITS.md"))
  Add-Bytes $z 'CODE 4 Setup/data/install.ps1' (Read-Script "$here\install.ps1"); Add-Bytes $z 'CODE 4 Setup/data/code4.ico' ([IO.File]::ReadAllBytes("$here\code4.ico"))
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $tmp, 'CODE 4 Setup/data/game.zip', 'NoCompression')
} finally { $z.Dispose() }
Remove-Item -LiteralPath $tmp -Force; "{0}  {1:N1} MB" -f $final, ((Get-Item $final).Length / 1MB)
