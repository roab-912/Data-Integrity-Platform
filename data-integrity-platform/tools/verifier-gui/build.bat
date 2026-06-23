@echo off
REM Build the standalone Windows .exe and copy it into the SaaS download folder.
REM Requires: Python 3.8+, PyInstaller and pycryptodome
REM   pip install pyinstaller pycryptodome
REM pycryptodome provides the native keccak-256 bundled into the exe so large
REM files hash in seconds (the pure-Python fallback is ~100x slower).

setlocal
cd /d "%~dp0"

python -m PyInstaller --onefile --windowed --name DataIntegrityVerifier --clean ^
  --hidden-import=Crypto.Hash.keccak verify_gui.py
if errorlevel 1 (
  echo Build failed.
  exit /b 1
)

copy /Y "dist\DataIntegrityVerifier.exe" "..\..\services\web\public\download\DataIntegrityVerifier.exe"
echo.
echo Done: services\web\public\download\DataIntegrityVerifier.exe
endlocal
