Unicode true
RequestExecutionLevel user
Name "知星本机监测组件"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\MindStellar\FlowComponent"
SetCompressor /SOLID lzma
SetCompressorDictSize 48
!include MUI2.nsh
!define MUI_WELCOMEPAGE_TITLE "安装知星本机监测组件"
!define MUI_WELCOMEPAGE_TEXT "安装后，可在知星网页、侧栏和 Windows 客户端直接开始心流。组件随当前用户登录待命，只在心流期间识别前台应用和可识别的浏览器地址。地址只保留域名和路径。可在知星的设置中关闭权限，或从 Windows 已安装的应用卸载。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
Section
  IfFileExists "$INSTDIR\FlowLauncher.exe" 0 +2
  ExecWait '"$INSTDIR\FlowLauncher.exe" --stop'
  SetOutPath "$INSTDIR"
  File "${STAGE}\node.exe"
  File "${STAGE}\Node-LICENSE.rtf"
  File "${STAGE}\FlowLauncher.exe"
  File "${STAGE}\MindStellar-flow.exe"
  File "${STAGE}\flow-component.mjs"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MindStellar Flow" '"$INSTDIR\FlowLauncher.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MindStellarFlow" "DisplayName" "知星本机监测组件"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MindStellarFlow" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MindStellarFlow" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  Exec '"$INSTDIR\FlowLauncher.exe"'
SectionEnd
Section "Uninstall"
  ExecWait '"$INSTDIR\FlowLauncher.exe" --stop'
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MindStellar Flow"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MindStellarFlow"
  Delete "$INSTDIR\FlowLauncher.exe"
  Delete "$INSTDIR\MindStellar-flow.exe"
  Delete "$INSTDIR\node.exe"
  Delete "$INSTDIR\Node-LICENSE.rtf"
  Delete "$INSTDIR\flow-component.mjs"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
