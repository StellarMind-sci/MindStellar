@echo off
cd /d "%~dp0"
if exist "dist\personal\MindStellar-win32-x64\MindStellar.exe" (
  start "" "dist\personal\MindStellar-win32-x64\MindStellar.exe"
) else (
  npm start
)
