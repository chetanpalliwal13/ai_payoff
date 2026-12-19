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

REM --- 1. find Python 3.11+ (an older Python such as 3.8 is left untouched) -------
REM  The IBKR library (ib_async) needs Python 3.10+, so if only an older Python is installed
REM  we download a private Python 3.12 into .tools\ with "uv". Nothing system-wide changes.
set "PY="
for %%c in ("py -3.13" "py -3.12" "py -3.11" "python") do (
  if not defined PY (
    %%~c -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 && set "PY=%%~c"
  )
)
set "UV=%ROOT%\.tools\uv.exe"
set "UV_PYTHON_INSTALL_DIR=%ROOT%\.tools\python"
if defined PY (
  for /f "delims=" %%v in ('!PY! -c "import sys; print(sys.version.split()[0])"') do echo [1/5] Python %%v found ^(!PY!^)
) else (
  echo [1/5] Python 3.11+ not found ^(older versions such as 3.8 are too old for the IBKR library^).
  echo       Downloading a private Python 3.12 into "%ROOT%\.tools" - your existing Python is not changed.
  if not exist "%UV%" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:UV_INSTALL_DIR='%ROOT%\.tools'; $env:UV_NO_MODIFY_PATH='1'; irm https://astral.sh/uv/install.ps1 | iex"
  )
  if not exist "%UV%" goto :fail_uv
)

REM --- 2. web app: use the prebuilt copy, rebuild only if Node.js is installed --------
where pnpm >nul 2>&1
if errorlevel 1 (
  if not exist "%ROOT%\frontend\dist\index.html" goto :fail_node
  echo [2/5] Node.js not installed - using the prebuilt web app ^(fine for normal use^)
  goto :python_env
)
for /f "delims=" %%v in ('node -v') do echo [2/5] Node %%v found
pushd "%ROOT%\frontend"
if not exist "node_modules" (
  echo [3/5] Installing web app packages ^(pnpm install, first run only^)...
  call pnpm install || (popd & goto :fail_step)
)
echo [3/5] Building web app...
call pnpm run build || (popd & goto :fail_step)
popd

:python_env
REM --- 4. Python environment ---------------------------------------------------
pushd "%ROOT%\backend"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import sys; sys.exit(0 if sys.version_info>=(3,11) else 1)" >nul 2>&1 || (echo       Removing old Python 3.8 environment... & rmdir /s /q ".venv")
)
if not exist ".venv\Scripts\python.exe" (
  echo [4/5] Creating Python environment...
  if defined PY (
    !PY! -m venv .venv || (popd & goto :fail_step)
  ) else (
    "%UV%" venv --python 3.12 .venv || (popd & goto :fail_step)
  )
)
echo [4/5] Installing Python packages ^(first run takes a few minutes^)...
if defined PY (
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q --upgrade pip
  ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt || (popd & goto :fail_step)
) else (
  "%UV%" pip install --python ".venv\Scripts\python.exe" -r requirements.txt || (popd & goto :fail_step)
)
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

:fail_uv
echo ERROR: could not download the private Python (no internet, or PowerShell blocked).
echo  Option 1: install Python 3.12 from https://www.python.org/downloads/windows/ ("Add python.exe to PATH").
echo            Your Python 3.8 can stay installed; both can live side by side.
echo  Option 2: check the internet connection / proxy and run this file again.
goto :end_fail

:fail_node
echo ERROR: the prebuilt web app is missing and Node.js is not installed.
echo  Install the LTS version from https://nodejs.org/ or run "git pull" to get the prebuilt app.
goto :end_fail

:fail_step
echo.
echo ERROR: the step above failed. Scroll up for the message, or copy this window's text and send it to Claude.
goto :end_fail

:end_fail
echo.
pause
exit /b 1
