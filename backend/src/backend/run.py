
from __future__ import annotations

import os
import sys
from pathlib import Path

import uvicorn


def run() -> None:
    """Start the FastAPI backend through Uvicorn."""
    src_dir = Path(__file__).resolve().parents[1]
    if str(src_dir) not in sys.path:
        sys.path.insert(0, str(src_dir))

    host = os.getenv("BACKEND_HOST", "127.0.0.1")
    port = int(os.getenv("BACKEND_PORT", "8000"))
    reload = os.getenv("BACKEND_RELOAD", "false").lower() in {"1", "true", "yes", "on"}

    uvicorn.run(
        "backend.main:app",
        host=host,
        port=port,
        reload=reload,
        app_dir=str(src_dir),
    )


if __name__ == "__main__":
    run()
