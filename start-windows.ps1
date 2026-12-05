# QuantDrift - one-command start on Windows without Docker.
# Requirements: Python 3.11+ and Node.js 20+ installed (python, npm on PATH).
# Usage (PowerShell):  Set-ExecutionPolicy -Scope Process Bypass; .\start-windows.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Push-Location "$root\frontend"
if (-not (Test-Path "node_modules")) { npm install }
npm run build
Pop-Location

Push-Location "$root\backend"
if (-not (Test-Path ".venv")) { python -m venv .venv }
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env"; Write-Host "Created backend\.env (MOCK mode). Edit QD_DATA_SOURCE=ibkr to start on TWS." }
Start-Process "http://127.0.0.1:8000"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
Pop-Location
