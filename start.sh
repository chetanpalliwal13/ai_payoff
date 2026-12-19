#!/usr/bin/env bash
# QuantDrift - one-command start on Linux/macOS without Docker (Python 3.11+, Node 20+, pnpm).
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
(cd "$root/frontend" && { [ -d node_modules ] || pnpm install; } && pnpm run build)
cd "$root/backend"
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt
[ -f .env ] || { cp .env.example .env; echo "Created backend/.env (MOCK mode)."; }
echo "Open http://127.0.0.1:8000"
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
