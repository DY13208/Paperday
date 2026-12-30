Unicode true
!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
Name "Paperday · 纸间"
OutFile "/output/Paperday-${VERSION}-Windows-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Paperday"
RequestExecutionLevel user
SetCompressor /SOLID zlib
BrandingText "Paperday ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Paperday"
VIAddVersionKey "FileDescription" "Paperday 安装程序"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Paperday"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Paperday"
!define MUI_ICON "/stage/Paperday/resources/app/icon.ico"
!define MUI_UNICON "/stage/Paperday/resources/app/icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Paperday.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
Var testMode
!macro checkRunning
 retry:
 IfFileExists "$INSTDIR\Paperday.exe" 0 clear
 ClearErrors
 FileOpen $1 "$INSTDIR\Paperday.exe" a
 IfErrors running
 FileClose $1
 Goto clear
 running:
 MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "请先从系统托盘退出 Paperday，再重试。" /SD IDCANCEL IDRETRY retry
 SetErrorLevel 2
 Abort
 clear:
!macroend
Function .onInit
 ${IfNot} ${RunningX64}
 MessageBox MB_OK "需要 64 位 Windows。" /SD IDOK
 Abort
 ${EndIf}
 ${GetParameters} $0
 ClearErrors
 ${GetOptions} $0 "/ISOLATED" $1
 IfErrors +2
 StrCpy $testMode "yes"
 !insertmacro checkRunning
FunctionEnd
Function un.onInit
 !insertmacro checkRunning
FunctionEnd
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File /r "/stage/Paperday/*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 ${If} $testMode == "yes"
 FileOpen $0 "$INSTDIR\.isolated-test" w
 FileClose $0
 ${Else}
 CreateShortCut "$SMPROGRAMS\Paperday.lnk" "$INSTDIR\Paperday.exe"
 CreateShortCut "$DESKTOP\Paperday.lnk" "$INSTDIR\Paperday.exe"
 WriteRegStr HKCU "${REGKEY}" "DisplayName" "Paperday"
 WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\Paperday.exe"
 WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "${REGKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
 WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
 WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
 WriteRegDWORD HKCU "${REGKEY}" "EstimatedSize" ${SIZE}
 ${EndIf}
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 IfFileExists "$INSTDIR\.isolated-test" isolated
 ReadRegStr $0 HKCU "${REGKEY}" "InstallLocation"
 StrCmp $0 "$INSTDIR" 0 isolated
 Delete "$SMPROGRAMS\Paperday.lnk"
 Delete "$DESKTOP\Paperday.lnk"
 DeleteRegKey HKCU "${REGKEY}"
 ReadRegStr $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Paperday"
 StrCmp $1 '"$INSTDIR\Paperday.exe"' 0 isolated
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Paperday"
 isolated:
 !include "/stage/files.nsh"
 Delete "$INSTDIR\.isolated-test"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
