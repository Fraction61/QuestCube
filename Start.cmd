@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "try { $r=Invoke-RestMethod 'http://127.0.0.1:4317/api/state' -TimeoutSec 2 -ErrorAction Stop; if ($null -ne $r.status) { exit 0 } } catch {} exit 1"
if not errorlevel 1 goto open
set "CUBE_NODE="
for /f "delims=" %%P in ('where node.exe 2^>nul') do if not defined CUBE_NODE set "CUBE_NODE=%%P"
if not defined CUBE_NODE for /f "usebackq delims=" %%P in (`powershell.exe -NoProfile -Command "Get-AppxPackage '*CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1"`) do set "CUBE_NODE=%%P"
if not defined CUBE_NODE (
 if /i "%~1"=="--background" exit /b 1
 echo Node.js 20+ is required for scheduled imports. Opening offline mode.
 start "" "public\index.html"
 exit /b 0
)
powershell.exe -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath $env:CUBE_NODE -ArgumentList 'server.cjs' -WorkingDirectory (Get-Location).Path"
powershell.exe -NoProfile -Command "Start-Sleep -Milliseconds 900"
:open
if /i "%~1"=="--background" exit /b 0
start "" "http://127.0.0.1:4317/"
