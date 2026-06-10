# Backend FastAPI

FastAPI backend for the `contracts/auth.md` and `contracts/planning_poker.md` contracts.

The Kanban board has no backend API. It is a frontend-only feature and persists exclusively in the browser's `localStorage`.

## Run Locally

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
docker compose -f docker-compose.dev.yml up -d
export DATABASE_URL=postgresql://onpprod:onpprod_dev_password@127.0.0.1:5432/onpprod_tools
python3 src/backend/run.py
```

Without `DATABASE_URL`, the backend still uses local SQLite as a fallback for quick tests.

## Variables

```bash
# Recommended in dev: local Postgres from docker-compose.dev.yml
export DATABASE_URL=postgresql://onpprod:onpprod_dev_password@127.0.0.1:5432/onpprod_tools

# Optional: Postgres connection retry/backoff
export DB_CONNECT_RETRIES=3
export DB_CONNECT_RETRY_DELAY_SECONDS=0.25
export DB_CONNECT_TIMEOUT_SECONDS=5

# Fallback: custom SQLite path
export ONPPROD_DB_PATH=/path/to/app.db

# Optional: comma-separated CORS origins
export BACKEND_CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Optional: host/port/reload for the src/backend/run.py launcher
export BACKEND_HOST=127.0.0.1
export BACKEND_PORT=8000
export BACKEND_RELOAD=true

# Optional: backend log level
export BACKEND_LOG_LEVEL=INFO
```

## Endpoints

Auth:

- `POST /api/auth/register/`
- `POST /api/auth/login/`
- `POST /api/auth/logout/`
- `GET /api/auth/user/`

Planning Poker:

- `POST /api/poker/rooms/`
- `POST /api/poker/rooms/{room_code}/join/`
- `WS /ws/poker/room/{room_code}/`

The WebSocket also accepts `nickname`, `is_observer`, or `role=observer` through the query string:

```text
ws://127.0.0.1:8000/ws/poker/room/AB12CD/?nickname=Facilitador&role=voter
```
