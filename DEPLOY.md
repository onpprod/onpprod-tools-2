# ONPPROD Tools - Official Docker Compose Deploy

This is the official production deploy for the ONPPROD tools stack.

The stack runs:

- `frontend`: Nginx serving the React build and proxying `/api` and `/ws`.
- `backend`: FastAPI application on the internal Docker network.
- `db`: PostgreSQL database with persistent Docker volume storage.

The default public URL configured in this repository is:

```text
http://192.168.100.8/
```

## Requirements

- Docker Engine
- Docker Compose plugin
- Server network interface with IP `192.168.100.8`
- Port `80/tcp` available on that IP

Check Docker:

```bash
docker --version
docker compose version
```

## Environment

The deploy reads variables from `.env` in the repository root.

Start from the example when provisioning a new machine:

```bash
cp .env.example .env
```

Required variables:

```env
APP_HOST=192.168.100.8
APP_PORT=80
BACKEND_CORS_ORIGINS=http://192.168.100.8,http://192.168.100.8:80

POSTGRES_DB=onpprod_tools
POSTGRES_USER=onpprod
POSTGRES_PASSWORD=replace-with-a-strong-password
DATABASE_URL=postgresql://onpprod:replace-with-a-strong-password@db:5432/onpprod_tools

DB_CONNECT_RETRIES=10
DB_CONNECT_RETRY_DELAY_SECONDS=0.5
DB_CONNECT_TIMEOUT_SECONDS=5
BACKEND_LOG_LEVEL=INFO
```

Use a strong `POSTGRES_PASSWORD`. If the password contains URL-special characters, URL-encode it in `DATABASE_URL`, or use an alphanumeric/hex password.

## Start

Build and start all services:

```bash
docker compose up -d --build
```

Verify service health:

```bash
docker compose ps
curl -i http://192.168.100.8/
curl -i http://192.168.100.8/health
```

The backend `/health` endpoint is available through the frontend proxy and should report the database backend as `postgres`.

## Logs

Follow all logs:

```bash
docker compose logs -f
```

Follow one service:

```bash
docker compose logs -f db
docker compose logs -f backend
docker compose logs -f frontend
```

## Update

After pulling or editing code:

```bash
docker compose up -d --build
docker compose ps
```

To restart without rebuilding:

```bash
docker compose restart
```

## Stop

Stop containers while preserving the database volume:

```bash
docker compose down
```

Do not use `docker compose down -v` in production unless you intentionally want to delete the PostgreSQL data volume.

## Database Persistence

PostgreSQL data is stored in the Docker volume:

```text
onpprod-tools-2_postgres_data
```

Inspect volumes:

```bash
docker volume ls | grep postgres_data
```

## Backup

Create a timestamped SQL backup:

```bash
set -a
source .env
set +a
mkdir -p backups
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > "backups/onpprod_tools_$(date +%Y%m%d_%H%M%S).sql"
```

If your shell does not load `.env`, use explicit values:

```bash
mkdir -p backups
docker compose exec -T db pg_dump -U onpprod onpprod_tools > "backups/onpprod_tools_$(date +%Y%m%d_%H%M%S).sql"
```

## Restore

Restore into a running database from a backup file:

```bash
set -a
source .env
set +a
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backups/backup-file.sql
```

For a clean restore, stop the app, recreate the database volume, start `db`, then restore:

```bash
docker compose down
docker volume rm onpprod-tools-2_postgres_data
docker compose up -d db
set -a
source .env
set +a
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backups/backup-file.sql
docker compose up -d --build
```

Only remove the volume when you are certain the backup is valid.

## Health Checks

The database healthcheck uses `pg_isready`.

The backend healthcheck calls:

```text
http://127.0.0.1:8000/health
```

The frontend is considered healthy when Nginx is running and reachable on:

```text
http://192.168.100.8/
```

## WebSocket

Planning Poker WebSocket traffic is served through the same frontend origin:

```text
ws://192.168.100.8/ws/poker/room/{room_code}/
```

Nginx forwards `/ws/` to the backend service internally.

## Migrating From The Old SQLite Deploy

The previous deploy used SQLite at `/app/data/app.db` inside a Docker volume. This Compose file now uses PostgreSQL as the official database.

Existing SQLite data is not automatically migrated. If old data must be preserved, export it before removing old volumes and import it into PostgreSQL with a deliberate migration script.

## Troubleshooting

Show the resolved Compose configuration:

```bash
docker compose config
```

Check whether the public port is bound:

```bash
ss -ltnp | grep ':80'
```

Check database connectivity from the backend container:

```bash
docker compose exec backend python -c "from backend.database import check_db; print(check_db())"
```

Rebuild from scratch while preserving database data:

```bash
docker compose down
docker compose build --no-cache
docker compose up -d
```
