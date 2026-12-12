@echo off
cd /d "%~dp0"
if exist "dist\windows-1.0.0\win-unpacked\MindStellar.exe" (
  start "" "dist\windows-1.0.0\win-unpacked\MindStellar.exe"
) else if exist "dist\personal\MindStellar-win32-x64\MindStellar.exe" (
  start "" "dist\personal\MindStellar-win32-x64\MindStellar.exe"
) else (
  npm start
)
