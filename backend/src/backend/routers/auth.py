from __future__ import annotations

from fastapi import APIRouter, Request, Response, status
from fastapi.responses import JSONResponse

from backend.schemas import LoginRequest, RegisterRequest
from backend.services.auth import (
    SESSION_COOKIE_NAME,
    authenticate_user,
    create_session,
    create_user,
    delete_session,
    get_current_user,
)


router = APIRouter(prefix="/api/auth", tags=["auth"])


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
    )


@router.post("/login/")
def login(payload: LoginRequest, response: Response):
    user = authenticate_user(payload.username, payload.password)
    if user is None:
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={
                "success": False,
                "error": "Invalid credentials or missing fields.",
            },
        )

    token = create_session(user["id"])
    _set_session_cookie(response, token)
    return {"success": True, "user": user}


@router.post("/register/", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response):
    try:
        user = create_user(payload.username, payload.email, payload.password)
    except ValueError as exc:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"success": False, "error": str(exc)},
        )

    token = create_session(user["id"])
    _set_session_cookie(response, token)
    return {"success": True, "user": user}


@router.post("/logout/")
def logout(request: Request, response: Response):
    delete_session(request.cookies.get(SESSION_COOKIE_NAME))
    response.delete_cookie(SESSION_COOKIE_NAME)
    return {"success": True}


@router.get("/user/")
def current_user(request: Request):
    user = get_current_user(request)
    if user is None:
        return {"is_authenticated": False, "user": None}
    return {"is_authenticated": True, "user": user}
