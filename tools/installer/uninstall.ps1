# Removes CODE 4 from this Windows account
param([switch]$Silent, [switch]$KeepSave)
Add-Type -AssemblyName System.Windows.Forms
$dir = $PSScriptRoot; $save = Join-Path $env:LOCALAPPDATA 'CODE 4 Save'
if (-not (Test-Path (Join-Path $dir 'code4-installed.txt'))) { [void][Windows.Forms.MessageBox]::Show('โฟลเดอร์นี้ไม่ใช่ที่ติดตั้งของ CODE 4 จึงไม่ลบอะไร', 'CODE 4'); exit 1 }
$open = @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -Property CommandLine | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($save) }).Count
if ($open) { if (-not $Silent) { [void][Windows.Forms.MessageBox]::Show('กรุณาปิดเกมก่อน แล้วลองถอนการติดตั้งอีกครั้ง', 'CODE 4') }; exit 1 }
if (-not $Silent) {
  if ([Windows.Forms.MessageBox]::Show('ถอนการติดตั้ง CODE 4 ออกจากเครื่องนี้ไหม', 'CODE 4', 'YesNo', 'Question') -ne 'Yes') { exit 0 }
  if (Test-Path $save) { $KeepSave = [Windows.Forms.MessageBox]::Show("เก็บเซฟเกมไว้ไหม`n`nใช่ = เก็บไว้เล่นต่อเมื่อติดตั้งใหม่`nไม่ใช่ = ลบทิ้งถาวร", 'CODE 4', 'YesNo', 'Question') -eq 'Yes' }
}
foreach ($f in [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) { $l = Join-Path $f 'CODE 4.lnk'; if (Test-Path $l) { Remove-Item -LiteralPath $l -Force } }
Remove-Item -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\CODE4' -Recurse -Force -ErrorAction SilentlyContinue
Set-Location $env:TEMP
foreach ($n in 'game', 'play.ps1', 'code4.ico', 'CREDITS.md', 'code4-installed.txt', 'uninstall.ps1') { $p = Join-Path $dir $n; if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force } }
if (-not (Get-ChildItem -LiteralPath $dir -Force)) { Remove-Item -LiteralPath $dir -Force }
if (-not $KeepSave -and (Test-Path $save)) { Remove-Item -LiteralPath $save -Recurse -Force }
if (-not $Silent) { [void][Windows.Forms.MessageBox]::Show('ถอนการติดตั้งเรียบร้อยแล้ว', 'CODE 4') }
