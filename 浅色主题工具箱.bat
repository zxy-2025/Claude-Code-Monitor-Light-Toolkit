@echo off
setlocal
set "ROOT=%~dp0"
cls
echo ==================================================
echo   Claude Code Monitor - Light Theme Kit
echo ==================================================
echo.
echo   1. Update + restore light theme
echo      (run this after installing a new upstream release)
echo.
echo   2. Restore light theme only
echo      (offline, instant, uses the cached build)
echo.
echo   3. Show version status
echo.
echo   4. Exit
echo.
set "choice="
set /p choice="Please choose [1-4]: "
if "%choice%"=="1" goto one
if "%choice%"=="2" goto two
if "%choice%"=="3" goto three
if "%choice%"=="4" goto done
echo Invalid choice.
timeout /t 2 >nul
goto menu

:one
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\update-light-theme.ps1"
goto done

:two
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\restore-light-theme.ps1"
goto done

:three
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\status-light-theme.ps1"
goto done

:done
echo.
pause
