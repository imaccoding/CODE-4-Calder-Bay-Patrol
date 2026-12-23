# Installs CODE 4 for the current Windows account. No administrator rights needed.
param([switch]$Silent, [string]$Picture)
$ErrorActionPreference = 'Stop'; $version = '@VERSION@'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, System.IO.Compression, System.IO.Compression.FileSystem
$zip = Join-Path $PSScriptRoot 'game.zip'; $dir = Join-Path $env:LOCALAPPDATA 'Programs\CODE 4'; $ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
function Get-Problem {
  if (-not (Test-Path $zip)) { return "ไม่พบไฟล์เกม`nกรุณาแตกไฟล์ ZIP ทั้งหมดก่อน แล้วเปิดตัวติดตั้งจากโฟลเดอร์ที่แตกออกมา" }
  if ([Environment]::OSVersion.Version.Major -lt 10) { return 'เกมนี้ต้องใช้ Windows 10 หรือ 11' }
  if ((New-Object IO.DriveInfo ($env:LOCALAPPDATA.Substring(0, 1))).AvailableFreeSpace -lt 600MB) { return 'พื้นที่ว่างไม่พอ ต้องมีอย่างน้อย 600 MB' }
  if (@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -Property CommandLine | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('CODE 4 Save') }).Count) { return 'เกมกำลังเปิดอยู่ กรุณาปิดเกมก่อนแล้วลองใหม่' }
}
function New-Link($folder) {
  # shortcuts made this way cannot hold Thai letters, so the text only uses the folder variable and the file is made in Public, then moved
  $tmp = Join-Path $env:PUBLIC 'code4-new.lnk'; $s = (New-Object -ComObject WScript.Shell).CreateShortcut($tmp); $s.TargetPath = $ps
  $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command `"& (Join-Path `$env:LOCALAPPDATA 'Programs\CODE 4\play.ps1')`""
  $s.IconLocation = '%LOCALAPPDATA%\Programs\CODE 4\code4.ico'; $s.Description = 'CODE 4 - Calder Bay Patrol'; $s.WindowStyle = 7; $s.Save(); Move-Item -LiteralPath $tmp (Join-Path $folder 'CODE 4.lnk') -Force
}
function Install-Game([bool]$desktop, [scriptblock]$step) {
  [void](New-Item -ItemType Directory -Force $dir)
  $old = Join-Path $dir 'game'; if (Test-Path $old) { Remove-Item -LiteralPath $old -Recurse -Force }
  $root = [IO.Path]::GetFullPath($dir) + '\'; $z = [IO.Compression.ZipFile]::OpenRead($zip)
  try {
    $n = 0; foreach ($e in $z.Entries) {
      $n++; if ($e.FullName -match '[\\/]$') { continue }
      $to = [IO.Path]::GetFullPath((Join-Path $dir $e.FullName)); if (-not $to.StartsWith($root)) { throw "ไฟล์ติดตั้งเสียหาย: $($e.FullName)" }
      $d = [IO.Path]::GetDirectoryName($to); if (-not [IO.Directory]::Exists($d)) { [void][IO.Directory]::CreateDirectory($d) }
      [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $to, $true); if ($n % 12 -eq 0) { & $step ($n / $z.Entries.Count) }
    }
  } finally { $z.Dispose() }
  Set-Content -LiteralPath (Join-Path $dir 'code4-installed.txt') "CODE 4 $version" -Encoding UTF8
  New-Link ([Environment]::GetFolderPath('Programs')); if ($desktop) { New-Link ([Environment]::GetFolderPath('Desktop')) }
  $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\CODE4'; [void](New-Item -Force $k); $un = "`"$ps`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dir\uninstall.ps1`""
  $v = @{ DisplayName = 'CODE 4 — Calder Bay Patrol'; DisplayVersion = $version; Publisher = 'CODE 4'; DisplayIcon = "$dir\code4.ico"; InstallLocation = $dir; UninstallString = $un; QuietUninstallString = "$un -Silent -KeepSave" }; foreach ($q in $v.Keys) { [void](New-ItemProperty -Path $k -Name $q -Value $v[$q] -Force) }
  $kb = [int]((Get-ChildItem -LiteralPath $dir -Recurse -File | Measure-Object Length -Sum).Sum / 1KB); foreach ($q in @{ EstimatedSize = $kb; NoModify = 1; NoRepair = 1 }.GetEnumerator()) { [void](New-ItemProperty -Path $k -Name $q.Key -Value $q.Value -PropertyType DWord -Force) }
  & $step 1
}
if ($Silent) { $p = Get-Problem; if ($p) { Write-Output "STOP: $p"; exit 1 }; Install-Game $true { }; Write-Output "installed to $dir"; exit 0 }

[Windows.Forms.Application]::EnableVisualStyles()
$navy = [Drawing.Color]::FromArgb(13, 24, 40); $gold = [Drawing.Color]::FromArgb(255, 184, 51); $soft = [Drawing.Color]::FromArgb(190, 203, 220); $blue = [Drawing.Color]::FromArgb(42, 107, 190)
$w = New-Object Windows.Forms.Form -Property @{ Text = 'ติดตั้ง CODE 4'; ClientSize = '560,330'; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; StartPosition = 'CenterScreen'; BackColor = $navy; ForeColor = 'White'; Font = (New-Object Drawing.Font 'Leelawadee UI', 10.5); AutoScaleMode = 'Dpi' }
$ico = Join-Path $PSScriptRoot 'code4.ico'; if (Test-Path $ico) { $w.Icon = New-Object Drawing.Icon $ico }
function Add-Text($t, $x, $y, $wd, $h, $size, $color, $style = 'Regular') { $l = New-Object Windows.Forms.Label -Property @{ Text = $t; Location = "$x,$y"; Size = "$wd,$h"; ForeColor = $color; Font = (New-Object Drawing.Font 'Leelawadee UI', $size, ([Drawing.FontStyle]$style)) }; $w.Controls.Add($l); $l }
[void](Add-Text 'CODE' 30 22 118 52 26 ([Drawing.Color]::White) 'Bold'); [void](Add-Text '4' 146 22 60 52 26 $gold 'Bold'); [void](Add-Text 'Calder Bay Patrol — เกมจำลองชีวิตตำรวจสายตรวจ' 34 76 490 26 10.5 $soft)
$msg = Add-Text "ติดตั้งเฉพาะบัญชีนี้ ไม่ต้องใช้สิทธิ์ผู้ดูแลระบบ ใช้พื้นที่ราว 170 MB`nต้องมี Microsoft Edge หรือ Google Chrome รุ่นล่าสุด" 34 122 490 56 10.5 ([Drawing.Color]::White)
$cb = New-Object Windows.Forms.CheckBox -Property @{ Text = 'สร้างทางลัดบนเดสก์ท็อป'; Checked = $true; Location = '36,188'; Size = '400,28'; FlatStyle = 'Standard' }; $w.Controls.Add($cb)
$bar = New-Object Windows.Forms.ProgressBar -Property @{ Location = '36,230'; Size = '488,14'; Maximum = 1000; Visible = $false }; $w.Controls.Add($bar)
function Add-Button($t, $x, $wd, $back) { $b = New-Object Windows.Forms.Button -Property @{ Text = $t; Location = "$x,272"; Size = "$wd,38"; FlatStyle = 'Flat'; BackColor = $back; ForeColor = 'White' }; $b.FlatAppearance.BorderSize = 0; $w.Controls.Add($b); $b }
$no = Add-Button 'ยกเลิก' 284 100 ([Drawing.Color]::FromArgb(38, 53, 74)); $ok = Add-Button 'ติดตั้ง' 394 130 $blue; $script:done = $false; $script:busy = $false; $w.AcceptButton = $ok
$no.Add_Click({ $w.Close() }); $w.Add_FormClosing({ if ($script:busy) { $_.Cancel = $true } })
$ok.Add_Click({
  if ($script:done) { Start-Process $ps -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dir\play.ps1`""; $w.Close(); return }
  $p = Get-Problem; if ($p) { [void][Windows.Forms.MessageBox]::Show($w, $p, 'CODE 4', 'OK', 'Warning'); return }
  $script:busy = $true; $ok.Enabled = $no.Enabled = $cb.Enabled = $false; $bar.Visible = $true; $msg.Text = 'กำลังติดตั้ง…'
  try { Install-Game $cb.Checked { param($q) $bar.Value = [int]($q * 1000); [Windows.Forms.Application]::DoEvents() }; $script:done = $true; $msg.Text = "ติดตั้งเสร็จแล้ว`nเปิดเล่นได้จากไอคอน CODE 4 ในเมนู Start หรือบนเดสก์ท็อป"; $cb.Visible = $false; $no.Text = 'ปิด'; $ok.Text = 'เล่นเลย' }
  catch { $msg.Text = 'ติดตั้งไม่สำเร็จ'; [void][Windows.Forms.MessageBox]::Show($w, $_.Exception.Message, 'CODE 4', 'OK', 'Error') }
  $script:busy = $false; $ok.Enabled = $no.Enabled = $true
})
if ($Picture) { $w.Show(); [Windows.Forms.Application]::DoEvents(); $bmp = New-Object Drawing.Bitmap $w.Width, $w.Height; $w.DrawToBitmap($bmp, (New-Object Drawing.Rectangle 0, 0, $w.Width, $w.Height)); $bmp.Save($Picture); $w.Close(); exit 0 }
$w.Add_Shown({ $w.WindowState = 'Normal'; $w.Activate() }); [void]$w.ShowDialog()
