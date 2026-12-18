@echo off
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
 echo Node.js 20 ou plus recent est requis.
 pause
 exit /b 1
)
node launcher.js
if errorlevel 1 pause
