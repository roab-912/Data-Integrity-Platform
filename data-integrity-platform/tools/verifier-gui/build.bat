@echo off
REM Build the standalone Windows .exe and copy it into the SaaS download folder.
REM Requires: Python 3.8+ and PyInstaller (pip install pyinstaller).

setlocal
cd /d "%~dp0"

python -m PyInstaller --onefile --windowed --name DataIntegrityVerifier --clean verify_gui.py
if errorlevel 1 (
  echo Build failed.
  exit /b 1
)

copy /Y "dist\DataIntegrityVerifier.exe" "..\..\services\web\public\download\DataIntegrityVerifier.exe"
echo.
echo Done: services\web\public\download\DataIntegrityVerifier.exe
endlocal
