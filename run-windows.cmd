@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24.14 or newer first.
  pause
  exit /b 1
)
node scripts/check.js
if errorlevel 1 (
  pause
  exit /b 1
)
node server.js
pause
