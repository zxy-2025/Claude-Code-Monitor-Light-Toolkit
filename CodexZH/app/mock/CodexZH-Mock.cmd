@echo off
rem CodexZH startup entry (path-independent).
rem Launches the unified supervisor (mock Statsig daemon + launch guard) with no visible window.
set "CODEXZH_NODE=%ProgramFiles%\nodejs\node.exe"
if not exist "%CODEXZH_NODE%" set "CODEXZH_NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not exist "%CODEXZH_NODE%" (
  for %%i in (node.exe) do set "CODEXZH_NODE=%%~$PATH:i"
)
if exist "%CODEXZH_NODE%" (
  start "" /min "%CODEXZH_NODE%" "%~dp0startup.mjs"
)
exit /b 0
