@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "HOST=127.0.0.1"
set "PORT=8771"
set "URL=http://%HOST%:%PORT%/"

curl.exe -fsS --max-time 2 "%URL%" >nul 2>&1
if not errorlevel 1 goto OPEN

where python >nul 2>&1
if not errorlevel 1 (
  start "DutyLine server" python -m http.server %PORT% --bind %HOST%
  goto WAIT
)
where py >nul 2>&1
if not errorlevel 1 (
  start "DutyLine server" py -3 -m http.server %PORT% --bind %HOST%
  goto WAIT
)

echo Python 3 was not found. Install Python, then run this launcher again.
pause
exit /b 1

:WAIT
set /a tries=0
:LOOP
set /a tries+=1
curl.exe -fsS --max-time 2 "%URL%" >nul 2>&1
if not errorlevel 1 goto OPEN
if %tries% GEQ 30 goto FAIL
timeout /t 1 /nobreak >nul
goto LOOP

:FAIL
echo DutyLine did not start. If another program is using port 8771, close it and try again.
pause
exit /b 1

:OPEN
start "" "%URL%"
echo DutyLine is open at %URL%
echo Leave the "DutyLine server" window open while you use it.
echo Close that window when you are done.
timeout /t 5 /nobreak >nul
exit /b 0
