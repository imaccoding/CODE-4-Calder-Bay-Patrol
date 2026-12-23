@echo off
cd /d "%~dp0"
if not exist "data\install.ps1" (
  echo Please extract the whole ZIP file first, then open this file again.
  pause
  exit /b 1
)
start "" "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "data\install.ps1"
