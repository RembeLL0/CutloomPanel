; Cutloom Premiere paneli — tek dosya kurulum. paketle.mjs derler: makensis /DSTAJ=... /DCIKTI=... /DSURUM=...
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
Name "Cutloom"
Caption "Cutloom · Premiere paneli kurulumu"
OutFile "${CIKTI}"
InstallDir "$APPDATA\Cutloom\premiere"
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true
BrandingText "Cutloom ${SURUM}"
VIProductVersion "${SURUM}.0"
VIAddVersionKey "ProductName" "Cutloom"
VIAddVersionKey "FileDescription" "Cutloom Premiere paneli kurulumu"
VIAddVersionKey "FileVersion" "${SURUM}"
VIAddVersionKey "ProductVersion" "${SURUM}"
VIAddVersionKey "LegalCopyright" "ANKA-HUT"

!define PANEL "$APPDATA\Adobe\CEP\extensions\com.cutloom.panel"
!define KALDIR_ANAHTAR "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cutloom"

Page instfiles
UninstPage instfiles

Var premiere

Function premiereKapaliMi
  tekrar:
  nsExec::Exec 'cmd /c tasklist /NH /FI "IMAGENAME eq Adobe Premiere Pro.exe" | find /I "Premiere"'
  Pop $0
  StrCmp $0 0 0 bitti
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Premiere Pro açık. Kaydedip kapat, sonra Yeniden Dene'ye bas." /SD IDCANCEL IDRETRY tekrar
  Abort
  bitti:
FunctionEnd

Section "Kur"
  Call premiereKapaliMi
  DetailPrint "Dosyalar kopyalanıyor..."
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "${STAJ}\*.*"

  DetailPrint "Premiere paneli kuruluyor..."
  RMDir /r "${PANEL}"
  CreateDirectory "${PANEL}"
  CopyFiles /SILENT "$INSTDIR\panel\*.*" "${PANEL}"

  ; imzasız paneller için Adobe'nin geliştirici ayarı (CEP 9-12)
  WriteRegStr HKCU "Software\Adobe\CSXS.9" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.10" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.11" "PlayerDebugMode" "1"
  WriteRegStr HKCU "Software\Adobe\CSXS.12" "PlayerDebugMode" "1"

  DetailPrint "Claude'a tanıtılıyor..."
  nsExec::Exec '"$INSTDIR\node.exe" "$INSTDIR\kurulum\kur.mjs"'
  Pop $0

  WriteUninstaller "$INSTDIR\Kaldir.exe"
  WriteRegStr HKCU "${KALDIR_ANAHTAR}" "DisplayName" "Cutloom (Premiere paneli)"
  WriteRegStr HKCU "${KALDIR_ANAHTAR}" "DisplayVersion" "${SURUM}"
  WriteRegStr HKCU "${KALDIR_ANAHTAR}" "Publisher" "ANKA-HUT"
  WriteRegStr HKCU "${KALDIR_ANAHTAR}" "UninstallString" '"$INSTDIR\Kaldir.exe"'
  WriteRegDWORD HKCU "${KALDIR_ANAHTAR}" "NoModify" 1
  WriteRegDWORD HKCU "${KALDIR_ANAHTAR}" "NoRepair" 1

  ; Premiere'i aç: panel kendiliğinden gelir
  ReadRegStr $premiere HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Adobe Premiere Pro.exe" ""
  StrCmp $premiere "" 0 ac
  FindFirst $0 $1 "$PROGRAMFILES64\Adobe\Adobe Premiere Pro*"
  FindClose $0
  StrCmp $1 "" yok
  StrCpy $premiere "$PROGRAMFILES64\Adobe\$1\Adobe Premiere Pro.exe"
  IfFileExists $premiere ac yok
  ac:
  MessageBox MB_OK|MB_ICONINFORMATION "Cutloom kuruldu.$\n$\nTamam'a basınca Premiere açılır, Cutloom paneli kendiliğinden gelir.$\nClaude açıksa bir kez kapatıp aç." /SD IDOK
  IfSilent son
  Exec '"$premiere"'
  Goto son
  yok:
  MessageBox MB_OK|MB_ICONINFORMATION "Cutloom kuruldu.$\n$\nPremiere Pro'yu açınca Cutloom paneli kendiliğinden gelir.$\nClaude açıksa bir kez kapatıp aç." /SD IDOK
  son:
SectionEnd

Section "Uninstall"
  nsExec::Exec '"$INSTDIR\node.exe" "$INSTDIR\kurulum\kur.mjs" --kaldir'
  Pop $0
  RMDir /r "${PANEL}"
  DeleteRegKey HKCU "${KALDIR_ANAHTAR}"
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
SectionEnd
