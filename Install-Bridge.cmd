@echo off
setlocal
cd /d "%~dp0"
if exist "data\bridge-env\Scripts\python.exe" goto deps
set "BRIDGE_PY="
for /f "usebackq delims=" %%P in (`powershell.exe -NoProfile -Command "Get-AppxPackage '*CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\python\python.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1"`) do set "BRIDGE_PY=%%P"
if not defined BRIDGE_PY goto usepy
"%BRIDGE_PY%" -m venv data\bridge-env
if errorlevel 1 goto error
goto deps
:usepy
py -3.12 -m venv data\bridge-env
if errorlevel 1 goto error
:deps
"data\bridge-env\Scripts\python.exe" -m pip install --only-binary=:all: --disable-pip-version-check -r bridge\requirements.txt
if errorlevel 1 goto error
echo InternCube components installed. Restart the local service.
exit /b 0
:error
echo Could not install the components. Check Python 3.12 x64 and network access.
pause
exit /b 1
