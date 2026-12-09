@echo off
rem CodexZH silent launcher (path-independent).
rem Delegates to wscript.exe so that the supervisor starts with no console window.
rem (wscript is used because cmd.exe's `start /min` is unreliable during the
rem  early Explorer phase of logon -- that was the root cause of the previous
rem  "nothing happens at boot" failure.)
wscript.exe "%~dp0CodexZH-Start.vbs"
exit /b 0
