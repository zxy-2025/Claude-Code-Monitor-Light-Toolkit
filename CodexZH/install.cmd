@echo off
rem CodexZH one-click installer.
rem Runs install.ps1 with the execution policy bypassed for this process only.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
echo.
pause
