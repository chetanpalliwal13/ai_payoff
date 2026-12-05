@echo off
setlocal EnableExtensions EnableDelayedExpansion
title QuantDrift
REM ---------------------------------------------------------------------------
REM  QuantDrift - start on Windows without Docker. Double-click this file.
REM  Needs: Python 3.11+ (python.org installer, "Add to PATH" ticked) and Node.js 20+ (LTS).
REM  The window stays open and shows what went wrong if a step fails.
REM ---------------------------------------------------------------------------

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
cd /d "%ROOT%" || goto :fail_root

echo.
echo  QuantDrift setup and start
echo  Folder: %ROOT%
echo.

REM --- 0. are we running from inside the zip (not extracted)? -----------------
if not exist "%ROOT%\backend\requirements.txt" goto :fail_layout
if not exist "%ROOT%\frontend\package.json" goto :fail_layout

REM --- 1. find Python ----------------------------------------------------------
set "PY="
where py >nul 2>&1 && (py -3 -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 && set "PY=py -3")
if not defined PY (
  where python >nul 2>&1 && (python -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 && set "PY=python")
)
if not defined PY goto :fail_python
for /f "delims=" %%v in ('%PY% -c "import sys; print(sys.version.split()[0])"') do set "PYVER=%%v"
echo [1/5] Python %PYVER% found (%PY%)

REM --- 2. find Node / npm ------------------------------------------------------
where node >nul 2>&1 || goto :fail_node
where npm >nul 2>&1 || goto :fail_node
for /f "delims=" %%v in ('node -v') do set "NODEVER=%%v"
echo [2/5] Node %NODEVER% found

REM --- 3. build the web app (first run takes a few minutes) -------------------
pushd "%ROOT%\frontend"
if not exist "node_modules" (
  echo [3/5] Installing web app packages ^(npm install^)...
  call npm install || (popd & goto :fail_step)
)
echo [3/5] Building web app...
call npm run build || (popd & goto :fail_step)
popd

REM --- 4. Python environment ---------------------------------------------------
pushd "%ROOT%\backend"
if not exist ".venv\Scripts\python.exe" (
  echo [4/5] Creating Python environment...
  %PY% -m venv .venv || (popd & goto :fail_step)
)
echo [4/5] Installing Python packages ^(first run takes a few minutes^)...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q --upgrade pip
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || (popd & goto :fail_step)
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo       Created backend\.env ^(starts in MOCK mode; connect IBKR from the Connect page^).
)

REM --- 5. start ----------------------------------------------------------------
echo [5/5] Starting QuantDrift at http://127.0.0.1:8000  ^(close this window to stop^)
start "" /min cmd /c "timeout /t 6 /nobreak >nul & start http://127.0.0.1:8000"
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
set "RC=%ERRORLEVEL%"
popd
echo.
echo QuantDrift stopped (exit code %RC%). If it stopped right away, the message above says why.
echo Common cause: port 8000 already in use - close the other program or restart Windows.
pause
exit /b %RC%

:fail_root
echo ERROR: cannot open folder "%ROOT%".
goto :end_fail

:fail_layout
echo ERROR: the "backend" and "frontend" folders were not found next to this file.
echo  - If you double-clicked inside the .zip, first right-click the zip ^> "Extract All...",
echo    then open the extracted folder and run start-windows.bat from there.
echo  - If you cloned from GitHub, run it from the repository's top folder.
goto :end_fail

:fail_python
echo ERROR: Python 3.11 or newer was not found.
echo  Install it from https://www.python.org/downloads/windows/ and tick "Add python.exe to PATH".
echo  Note: the "python" that opens the Microsoft Store does not count - install from python.org.
echo  Then close this window and double-click start-windows.bat again.
goto :end_fail

:fail_node
echo ERROR: Node.js was not found.
echo  Install the LTS version from https://nodejs.org/ then close this window and run this file again.
goto :end_fail

:fail_step
echo.
echo ERROR: the step above failed. Scroll up for the message, or copy this window's text and send it to Claude.
goto :end_fail

:end_fail
echo.
pause
exit /b 1
