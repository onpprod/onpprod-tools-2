from __future__ import annotations

import os
import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.database import DatabaseUnavailableError, check_db, database_backend, init_db
from backend.routers import auth, poker


def _configure_logging() -> None:
    level_name = os.getenv("BACKEND_LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)
    backend_logger = logging.getLogger("backend")
    backend_logger.setLevel(level)
    if not backend_logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            logging.Formatter("%(levelname)s:%(name)s:%(message)s")
        )
        backend_logger.addHandler(handler)
    backend_logger.propagate = False


_configure_logging()
logger = logging.getLogger("backend.main")


def _allowed_origins() -> list[str]:
    configured = os.getenv("BACKEND_CORS_ORIGINS")
    if configured:
        return [origin.strip() for origin in configured.split(",") if origin.strip()]
    return [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


app = FastAPI(
    title="ONPPROD Tools API",
    description="FastAPI backend implementing the auth and Planning Poker contracts.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(poker.router)
app.include_router(poker.websocket_router)


@app.on_event("startup")
def on_startup() -> None:
    logger.info("backend_startup_initializing_database backend=%s", database_backend())
    init_db()
    logger.info("backend_startup_database_ready backend=%s", database_backend())


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    path = request.url.path
    if path.startswith("/api/auth/"):
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={
                "success": False,
                "error": "Invalid credentials or missing fields.",
            },
        )
    if path.startswith("/api/poker/"):
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"error": "Invalid payload."},
        )
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": exc.errors()},
    )


@app.exception_handler(DatabaseUnavailableError)
async def database_unavailable_handler(request: Request, exc: DatabaseUnavailableError):
    logger.warning(
        "request_database_unavailable path=%s method=%s error=%s",
        request.url.path,
        request.method,
        exc,
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "unavailable",
            "error": "Database unavailable. Please try again shortly.",
        },
    )


@app.get("/")
def root():
    return {
        "status": "ok",
        "service": "onpprod-tools-api",
        "contracts": ["auth", "planning_poker"],
    }


@app.get("/health")
def health():
    try:
        return {"status": "ok", "database": check_db()}
    except DatabaseUnavailableError as exc:
        logger.warning("health_database_unavailable error=%s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "database": {
                    "status": "unavailable",
                    "backend": database_backend(),
                },
            },
        )
