; Versions up to 1.2.1 were installed by a script: take them away first, but leave the career. The game brings it over when it starts
!macro customInit
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\CODE 4\code4-installed.txt"
    nsExec::Exec '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$LOCALAPPDATA\Programs\CODE 4\uninstall.ps1" -Silent -KeepSave'
    Pop $0
  ${EndIf}
!macroend
