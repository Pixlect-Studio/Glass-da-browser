Unicode true
!ifndef VERSION
!define VERSION "4.2.0"
!endif
!include MUI2.nsh
!include LogicLib.nsh
!define APP "Liquid Browser"
!define EXE "LiquidBrowser.exe"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\LiquidBrowser"
Name "${APP}"
OutFile "..\dist\Liquid-Browser-Setup.exe"
; One fixed folder per user: no admin password, and uninstalling can only ever remove this folder.
InstallDir "$LOCALAPPDATA\Programs\Liquid Browser"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 96
BrandingText "${APP} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Pixlect Studio"
VIAddVersionKey "LegalCopyright" "Pixlect Studio"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${APP} ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "This installs ${APP}, or updates the one you already have.$\r$\n$\r$\nYour sites, settings and background are kept.$\r$\n$\r$\nClick Install to start."
!define MUI_WELCOMEPAGE_TITLE_3LINES
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "All done"
!define MUI_FINISHPAGE_TEXT "${APP} is installed. You'll find it on your desktop and in the Start menu."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APP}"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Waits until a program file is free. ASK runs it with --quit, which makes an open browser save and close.
!macro WAITCLOSED FILE ASK UID
  ${If} ${FileExists} "${FILE}"
    StrCpy $1 0
    try_${UID}:
      ClearErrors
      FileOpen $0 "${FILE}" a
      IfErrors 0 free_${UID}
      ${If} $1 == 0
      ${AndIf} "${ASK}" == "yes"
        Exec '"${FILE}" --quit'
      ${EndIf}
      IntOp $1 $1 + 1
      Sleep 500
      IntCmp $1 20 0 try_${UID} 0
      MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Please close the browser, then click Retry." /SD IDCANCEL IDRETRY again_${UID}
      Abort "The browser is still open."
    again_${UID}:
      StrCpy $1 1
      Goto try_${UID}
    free_${UID}:
      FileClose $0
  ${EndIf}
!macroend

Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Liquid Browser"
FunctionEnd

; Updates started inside the browser are quiet, then open the new version.
Function .onInstSuccess
  IfSilent 0 +2
    Exec '"$INSTDIR\${EXE}"'
FunctionEnd

Section "Install"
  SetDetailsPrint both
  DetailPrint "Checking for an open browser..."
  !insertmacro WAITCLOSED "$INSTDIR\${EXE}" "yes" new
  !insertmacro WAITCLOSED "$LOCALAPPDATA\Programs\Glass-da-browser\GlassDaBrowserApp.exe" "yes" p36
  !insertmacro WAITCLOSED "$LOCALAPPDATA\GlassBrowser\app\GlassDaBrowserApp.exe" "no" p35
  !insertmacro WAITCLOSED "$LOCALAPPDATA\GlassBrowser\app\Glass Browser.exe" "no" p34
  !insertmacro WAITCLOSED "$LOCALAPPDATA\Programs\Glass Browser\Glass Browser.exe" "no" old

  DetailPrint "Copying files. This can take a minute..."
  SetDetailsPrint textonly
  RMDir /r "$INSTDIR"
  ClearErrors
  SetOutPath "$INSTDIR"
  SetOverwrite try
  ; dxcompiler/dxil only speed up WebGPU, and Chromium falls back to d3dcompiler_47. Leaving them out keeps this under GitHub's 100 MB file limit.
  File /r /x dxcompiler.dll /x dxil.dll "..\dist\win-unpacked\*.*"
  SetDetailsPrint both
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR\${EXE}"
  ${OrIfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    MessageBox MB_OK|MB_ICONEXCLAMATION "Some files couldn't be copied. Your antivirus may have blocked them, or the disk may be full (it needs about 400 MB).$\r$\n$\r$\nFolder: $INSTDIR" /SD IDOK
    Abort "Some files couldn't be copied."
  ${EndIf}

  ; Tidy up versions from before this installer.
  RMDir /r "$LOCALAPPDATA\Programs\Glass-da-browser"
  Delete "$DESKTOP\Glass-da-browser.lnk"
  Delete "$SMPROGRAMS\Glass-da-browser.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GlassDaBrowser"
  RMDir /r "$LOCALAPPDATA\GlassBrowser\app"
  RMDir "$LOCALAPPDATA\GlassBrowser"
  RMDir /r "$LOCALAPPDATA\Programs\Glass Browser"
  Delete "$DESKTOP\Glass Browser.lnk"
  Delete "$SMPROGRAMS\Glass Browser.lnk"
  DeleteRegKey HKCU "Software\GlassBrowser"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GlassBrowser"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ; Tell Windows to refresh its saved icons.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Pixlect Studio"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro WAITCLOSED "$INSTDIR\${EXE}" "yes" un
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Liquid Browser"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
