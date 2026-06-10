from __future__ import annotations

import logging

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status
from fastapi.responses import JSONResponse

from backend.database import DatabaseUnavailableError
from backend.schemas import PokerRoomRequest
from backend.services.auth import SESSION_COOKIE_NAME, get_user_by_session
from backend.services.poker import (
    ParticipantIdentityError,
    create_room_record,
    is_valid_room_code,
    normalize_room_code,
    poker_manager,
    reserve_participant,
    room_exists,
)


router = APIRouter(prefix="/api/poker", tags=["planning-poker"])
websocket_router = APIRouter(tags=["planning-poker-websocket"])
logger = logging.getLogger("backend.websocket")


@router.post("/rooms/", status_code=status.HTTP_201_CREATED)
async def create_room(payload: PokerRoomRequest):
    code = create_room_record()
    participant = reserve_participant(
        code,
        payload.nickname,
        payload.is_observer,
        payload.participant_secret,
    )
    await poker_manager.get_or_create_room(code)
    return {
        "room_code": code,
        "nickname": participant["nickname"],
        "is_observer": participant["is_observer"],
        "participant_secret": participant["participant_secret"],
    }


@router.post("/rooms/{room_code}/join/")
async def join_room(room_code: str, payload: PokerRoomRequest):
    code = normalize_room_code(room_code)
    if not is_valid_room_code(code) or not room_exists(code):
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={"error": "Room not found or expired."},
        )

    try:
        participant = reserve_participant(
            code,
            payload.nickname,
            payload.is_observer,
            payload.participant_secret,
        )
    except ParticipantIdentityError as exc:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"error": str(exc)},
        )

    await poker_manager.get_or_create_room(code)
    return {
        "room_code": code,
        "nickname": participant["nickname"],
        "is_observer": participant["is_observer"],
        "participant_secret": participant["participant_secret"],
    }


@websocket_router.websocket("/ws/poker/room/{room_code}/")
async def poker_room_websocket(
    websocket: WebSocket,
    room_code: str,
    nickname: str | None = Query(default=None),
    participant_secret: str | None = Query(default=None),
    is_observer: bool | None = Query(default=None),
    role: str | None = Query(default=None),
):
    code = normalize_room_code(room_code)
    try:
        room_available = is_valid_room_code(code) and room_exists(code)
    except DatabaseUnavailableError as exc:
        logger.warning("websocket_db_unavailable_before_accept room=%s error=%s", code, exc)
        await websocket.close(
            code=status.WS_1011_INTERNAL_ERROR,
            reason="Database unavailable.",
        )
        return

    if not room_available:
        logger.warning("websocket_room_rejected room=%s reason=invalid_or_missing", code)
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Room not found or invalid room code.",
        )
        return

    resolved_nickname = _resolve_nickname(websocket, nickname)
    resolved_is_observer = _resolve_is_observer(is_observer, role)
    try:
        room, client_id = await poker_manager.connect(
            code,
            websocket,
            resolved_nickname,
            resolved_is_observer,
            participant_secret,
        )
    except ParticipantIdentityError as exc:
        logger.warning("websocket_identity_rejected room=%s reason=%s", code, exc)
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason=str(exc),
        )
        return
    except DatabaseUnavailableError as exc:
        logger.warning("websocket_db_unavailable_on_connect room=%s error=%s", code, exc)
        await websocket.close(
            code=status.WS_1011_INTERNAL_ERROR,
            reason="Database unavailable.",
        )
        return

    try:
        while True:
            raw_data = await websocket.receive_text()
            await poker_manager.handle_message(room, client_id, raw_data)
    except WebSocketDisconnect:
        await poker_manager.disconnect(room, client_id, websocket)
    except DatabaseUnavailableError as exc:
        logger.warning("websocket_db_unavailable_during_session room=%s error=%s", code, exc)
        await _close_ws(websocket, status.WS_1011_INTERNAL_ERROR, "Database unavailable.")
        await poker_manager.disconnect(room, client_id, websocket, persist=False)
    except Exception:
        logger.exception("websocket_unhandled_error room=%s", code)
        await poker_manager.disconnect(room, client_id, websocket)
        raise


def _resolve_nickname(websocket: WebSocket, nickname: str | None) -> str:
    if nickname and nickname.strip():
        return nickname.strip()

    token = websocket.cookies.get(SESSION_COOKIE_NAME)
    user = get_user_by_session(token)
    if user is not None:
        return user["username"]

    return "Anonymous"


def _resolve_is_observer(is_observer: bool | None, role: str | None) -> bool:
    if is_observer is not None:
        return is_observer
    return (role or "").strip().lower() == "observer"


async def _close_ws(websocket: WebSocket, code: int, reason: str) -> None:
    try:
        await websocket.close(code=code, reason=reason)
    except RuntimeError:
        pass
