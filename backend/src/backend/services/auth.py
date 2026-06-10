from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Request

from backend.database import get_connection, is_unique_violation


SESSION_COOKIE_NAME = "session_token"
SESSION_TTL_DAYS = 7
_HASH_ALGORITHM = "pbkdf2_sha256"
_HASH_ITERATIONS = 390_000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _to_user(row: Any) -> dict[str, Any]:
    return {"id": row["id"], "username": row["username"], "email": row["email"]}


def _encode(value: bytes) -> str:
    return base64.b64encode(value).decode("ascii")


def _decode(value: str) -> bytes:
    return base64.b64decode(value.encode("ascii"))


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        _HASH_ITERATIONS,
    )
    return f"{_HASH_ALGORITHM}${_HASH_ITERATIONS}${_encode(salt)}${_encode(digest)}"


def verify_password(password: str, password_hash: str) -> bool:
    try:
        algorithm, iterations, salt, expected_digest = password_hash.split("$", 3)
        if algorithm != _HASH_ALGORITHM:
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            _decode(salt),
            int(iterations),
        )
        return hmac.compare_digest(digest, _decode(expected_digest))
    except Exception:
        return False


def create_user(username: str, email: str, password: str) -> dict[str, Any]:
    now = _utcnow().isoformat()
    username = username.strip()
    email = email.strip()
    with get_connection() as conn:
        try:
            conn.execute(
                """
                INSERT INTO users (username, email, password_hash, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (username, email, hash_password(password), now),
            )
        except Exception as exc:
            if is_unique_violation(exc, "username"):
                raise ValueError("This username is already in use.") from exc
            if is_unique_violation(exc, "email"):
                raise ValueError("This email is already in use.") from exc
            raise ValueError("Could not create the user.") from exc

        row = conn.execute(
            "SELECT id, username, email FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    return _to_user(row)


def authenticate_user(username: str, password: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash FROM users WHERE lower(username) = lower(?)",
            (username.strip(),),
        ).fetchone()
    if row is None or not verify_password(password, row["password_hash"]):
        return None
    return _to_user(row)


def create_session(user_id: int) -> str:
    now = _utcnow()
    token = secrets.token_urlsafe(32)
    expires_at = now + timedelta(days=SESSION_TTL_DAYS)
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO sessions (token, user_id, expires_at, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (token, user_id, expires_at.isoformat(), now.isoformat()),
        )
    return token


def delete_session(token: str | None) -> None:
    if not token:
        return
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def get_user_by_session(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None

    now = _utcnow().isoformat()
    with get_connection() as conn:
        expired_rows = conn.execute(
            "SELECT token FROM sessions WHERE token = ? AND expires_at <= ?",
            (token, now),
        ).fetchall()
        if expired_rows:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            return None

        row = conn.execute(
            """
            SELECT users.id, users.username, users.email
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token = ? AND sessions.expires_at > ?
            """,
            (token, now),
        ).fetchone()

    return _to_user(row) if row is not None else None


def get_current_user(request: Request) -> dict[str, Any] | None:
    return get_user_by_session(request.cookies.get(SESSION_COOKIE_NAME))
