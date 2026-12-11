@echo off
rem Codex (Chinese UI) - seamless localization launcher (path-independent).
rem Starts Codex through Open-CodexZH.ps1 so the native Statsig mock is used.
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0Open-CodexZH.ps1"
exit /b 0
