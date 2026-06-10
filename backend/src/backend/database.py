from __future__ import annotations

import os
import sqlite3
import time
from contextlib import contextmanager
import logging
from pathlib import Path
from typing import Any, Iterator

try:
    import psycopg
    from psycopg import errors as psycopg_errors
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover - exercised when running without Postgres deps.
    psycopg = None
    psycopg_errors = None
    dict_row = None


BACKEND_ROOT = Path(__file__).resolve().parent.parent
DATABASE_PATH = Path(os.getenv("ONPPROD_DB_PATH", BACKEND_ROOT / "data" / "app.db"))
logger = logging.getLogger("backend.database")


class DatabaseUnavailableError(RuntimeError):
    """Raised when the configured database cannot be reached reliably."""


def _database_url() -> str | None:
    return os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or os.getenv("POSTGRES_DSN")


def _env_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return max(0.0, float(os.getenv(name, str(default))))
    except ValueError:
        return default


class DatabaseConnection:
    def __init__(self, raw_connection: Any, backend: str) -> None:
        self.raw_connection = raw_connection
        self.backend = backend

    def execute(self, sql: str, params: tuple[Any, ...] = ()):
        if self.backend == "postgres":
            sql = sql.replace("?", "%s")
        return self.raw_connection.execute(sql, params)

    def commit(self) -> None:
        self.raw_connection.commit()

    def rollback(self) -> None:
        self.raw_connection.rollback()

    def close(self) -> None:
        self.raw_connection.close()


def database_backend() -> str:
    return "postgres" if _database_url() else "sqlite"


@contextmanager
def get_connection() -> Iterator[DatabaseConnection]:
    backend = database_backend()
    if backend == "postgres":
        if psycopg is None or dict_row is None:
            raise RuntimeError(
                "DATABASE_URL is configured, but psycopg is not installed. "
                "Install the dependencies from requirements.txt."
            )
        raw_connection = _connect_postgres()
    else:
        raw_connection = _connect_sqlite()

    conn = DatabaseConnection(raw_connection, backend)
    try:
        yield conn
        conn.commit()
    except Exception as exc:
        try:
            conn.rollback()
        except Exception:
            logger.exception("database_rollback_failed backend=%s", backend)
        if _is_connection_error(exc):
            logger.warning("database_operation_unavailable backend=%s error=%s", backend, exc)
            raise DatabaseUnavailableError("Database unavailable.") from exc
        raise
    finally:
        try:
            conn.close()
        except Exception:
            logger.exception("database_close_failed backend=%s", backend)


def _connect_postgres() -> Any:
    if psycopg is None or dict_row is None:
        raise RuntimeError("psycopg is not installed.")

    dsn = _database_url()
    attempts = _env_int("DB_CONNECT_RETRIES", 3)
    base_delay = _env_float("DB_CONNECT_RETRY_DELAY_SECONDS", 0.25)
    timeout = _env_int("DB_CONNECT_TIMEOUT_SECONDS", 5)
    last_exc: Exception | None = None

    for attempt in range(1, attempts + 1):
        try:
            connection = psycopg.connect(dsn, row_factory=dict_row, connect_timeout=timeout)
            if attempt > 1:
                logger.info("database_reconnected backend=postgres attempt=%s", attempt)
            return connection
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "database_connect_failed backend=postgres attempt=%s/%s error=%s",
                attempt,
                attempts,
                exc,
            )
            if attempt < attempts:
                time.sleep(base_delay * (2 ** (attempt - 1)))

    logger.error("database_unavailable backend=postgres attempts=%s", attempts)
    raise DatabaseUnavailableError("Postgres database unavailable.") from last_exc


def _connect_sqlite() -> sqlite3.Connection:
    try:
        DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
        raw_connection = sqlite3.connect(DATABASE_PATH)
        raw_connection.row_factory = sqlite3.Row
        raw_connection.execute("PRAGMA foreign_keys = ON")
        return raw_connection
    except sqlite3.Error as exc:
        logger.error("database_unavailable backend=sqlite path=%s error=%s", DATABASE_PATH, exc)
        raise DatabaseUnavailableError("SQLite database unavailable.") from exc


def is_unique_violation(exc: Exception, *tokens: str) -> bool:
    message = str(exc).lower()
    token_matches = not tokens or any(token.lower() in message for token in tokens)
    if isinstance(exc, sqlite3.IntegrityError):
        return "unique" in message and token_matches
    if psycopg_errors is not None and isinstance(exc, psycopg_errors.UniqueViolation):
        constraint = (getattr(getattr(exc, "diag", None), "constraint_name", "") or "").lower()
        return not tokens or any(token.lower() in constraint or token.lower() in message for token in tokens)
    return False


def _is_connection_error(exc: Exception) -> bool:
    if isinstance(exc, DatabaseUnavailableError):
        return True
    if isinstance(exc, sqlite3.OperationalError):
        return True
    if psycopg is not None and isinstance(exc, (psycopg.OperationalError, psycopg.InterfaceError)):
        return True
    return False


def check_db() -> dict[str, Any]:
    backend = database_backend()
    started_at = time.perf_counter()
    try:
        with get_connection() as conn:
            conn.execute("SELECT 1").fetchone()
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - started_at) * 1000, 2)
        unavailable = _is_connection_error(exc)
        logger.warning(
            "database_health_failed backend=%s latency_ms=%s unavailable=%s error=%s",
            backend,
            elapsed_ms,
            unavailable,
            exc,
        )
        if unavailable:
            raise DatabaseUnavailableError("Healthcheck do banco falhou.") from exc
        raise

    elapsed_ms = round((time.perf_counter() - started_at) * 1000, 2)
    logger.info("database_health_ok backend=%s latency_ms=%s", backend, elapsed_ms)
    return {"status": "ok", "backend": backend, "latency_ms": elapsed_ms}


def init_db() -> None:
    with get_connection() as conn:
        if conn.backend == "postgres":
            _init_postgres(conn)
        else:
            _init_sqlite(conn)


def _init_postgres(conn: DatabaseConnection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id BIGSERIAL PRIMARY KEY,
            username TEXT NOT NULL,
            email TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL
        )
        """
    )
    conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_username_ci_unique ON users (lower(username))")
    conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_email_ci_unique ON users (lower(email))")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_rooms (
            room_code TEXT PRIMARY KEY,
            round_number INTEGER NOT NULL DEFAULT 1,
            revealed BOOLEAN NOT NULL DEFAULT FALSE,
            state_version INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL
        )
        """
    )
    conn.execute("ALTER TABLE poker_rooms ADD COLUMN IF NOT EXISTS round_number INTEGER NOT NULL DEFAULT 1")
    conn.execute("ALTER TABLE poker_rooms ADD COLUMN IF NOT EXISTS revealed BOOLEAN NOT NULL DEFAULT FALSE")
    conn.execute("ALTER TABLE poker_rooms ADD COLUMN IF NOT EXISTS state_version INTEGER NOT NULL DEFAULT 0")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_participants (
            participant_id TEXT PRIMARY KEY,
            room_code TEXT NOT NULL REFERENCES poker_rooms(room_code) ON DELETE CASCADE,
            nickname TEXT NOT NULL,
            participant_secret TEXT,
            is_observer BOOLEAN NOT NULL DEFAULT FALSE,
            is_online BOOLEAN NOT NULL DEFAULT FALSE,
            joined_at TIMESTAMPTZ NOT NULL,
            last_seen_at TIMESTAMPTZ NOT NULL
        )
        """
    )
    conn.execute("ALTER TABLE poker_participants ADD COLUMN IF NOT EXISTS participant_secret TEXT")
    conn.execute(
        """
        CREATE UNIQUE INDEX IF NOT EXISTS poker_participants_room_nickname_ci_unique
        ON poker_participants (room_code, lower(nickname))
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_votes (
            room_code TEXT NOT NULL REFERENCES poker_rooms(room_code) ON DELETE CASCADE,
            participant_id TEXT NOT NULL REFERENCES poker_participants(participant_id) ON DELETE CASCADE,
            round_number INTEGER NOT NULL,
            vote TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL,
            PRIMARY KEY (room_code, participant_id, round_number)
        )
        """
    )


def _init_sqlite(conn: DatabaseConnection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE COLLATE NOCASE,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_rooms (
            room_code TEXT PRIMARY KEY,
            round_number INTEGER NOT NULL DEFAULT 1,
            revealed INTEGER NOT NULL DEFAULT 0,
            state_version INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    _sqlite_add_column(conn, "poker_rooms", "round_number", "INTEGER NOT NULL DEFAULT 1")
    _sqlite_add_column(conn, "poker_rooms", "revealed", "INTEGER NOT NULL DEFAULT 0")
    _sqlite_add_column(conn, "poker_rooms", "state_version", "INTEGER NOT NULL DEFAULT 0")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_participants (
            participant_id TEXT PRIMARY KEY,
            room_code TEXT NOT NULL,
            nickname TEXT NOT NULL,
            participant_secret TEXT,
            is_observer INTEGER NOT NULL DEFAULT 0,
            is_online INTEGER NOT NULL DEFAULT 0,
            joined_at TEXT NOT NULL,
            last_seen_at TEXT NOT NULL,
            UNIQUE(room_code, nickname COLLATE NOCASE),
            FOREIGN KEY (room_code) REFERENCES poker_rooms(room_code) ON DELETE CASCADE
        )
        """
    )
    _sqlite_add_column(conn, "poker_participants", "participant_secret", "TEXT")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS poker_votes (
            room_code TEXT NOT NULL,
            participant_id TEXT NOT NULL,
            round_number INTEGER NOT NULL,
            vote TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (room_code, participant_id, round_number),
            FOREIGN KEY (room_code) REFERENCES poker_rooms(room_code) ON DELETE CASCADE,
            FOREIGN KEY (participant_id) REFERENCES poker_participants(participant_id) ON DELETE CASCADE
        )
        """
    )


def _sqlite_add_column(
    conn: DatabaseConnection,
    table_name: str,
    column_name: str,
    definition: str,
) -> None:
    columns = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    if column_name not in columns:
        conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {definition}")
