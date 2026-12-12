@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python scripts\server.py --open
) else (
  py -3 scripts\server.py --open
)
if errorlevel 1 pause
