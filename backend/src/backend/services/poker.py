from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import random
import secrets
import string
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect, WebSocketState

from backend.database import DatabaseUnavailableError, get_connection, is_unique_violation


ROOM_CODE_ALPHABET = string.ascii_uppercase + string.digits
ROOM_CODE_LENGTH = 6
MAX_ROOM_CODE_LENGTH = 12
ALLOWED_VOTES = {"?", "0", "1", "2", "3", "5", "8"}
logger = logging.getLogger("backend.websocket")


class ParticipantIdentityError(ValueError):
    """Raised when a nickname is already reserved by another participant session."""


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_room_code(room_code: str) -> str:
    return room_code.strip().upper()


def is_valid_room_code(room_code: str) -> bool:
    code = normalize_room_code(room_code)
    return (
        ROOM_CODE_LENGTH <= len(code) <= MAX_ROOM_CODE_LENGTH
        and all(character in ROOM_CODE_ALPHABET for character in code)
    )


def _generate_room_code() -> str:
    return "".join(random.SystemRandom().choice(ROOM_CODE_ALPHABET) for _ in range(ROOM_CODE_LENGTH))


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value != 0
    return str(value).strip().lower() in {"1", "true", "t", "yes", "y", "on"}


def _participant_id(room_code: str, nickname: str) -> str:
    identity = f"{normalize_room_code(room_code)}:{nickname.strip().casefold()}"
    return hashlib.sha256(identity.encode("utf-8")).hexdigest()[:32]


def _generate_participant_secret() -> str:
    return secrets.token_urlsafe(32)


def _safe_nickname(nickname: str) -> str:
    nickname = nickname.strip()
    if not nickname:
        return "Anonymous"
    return nickname[:60]


def _secret_matches(expected: str | None, provided: str | None) -> bool:
    if not expected or not provided:
        return False
    return secrets.compare_digest(expected, provided)


def room_exists(room_code: str) -> bool:
    code = normalize_room_code(room_code)
    if not is_valid_room_code(code):
        return False
    with get_connection() as conn:
        row = conn.execute(
            "SELECT room_code FROM poker_rooms WHERE room_code = ?",
            (code,),
        ).fetchone()
    return row is not None


def create_room_record() -> str:
    for _ in range(20):
        code = _generate_room_code()
        if ensure_room_record(code, fail_if_exists=True):
            logger.info("poker_room_created room=%s", code)
            return code
    raise RuntimeError("Could not generate a unique room code.")


def reserve_participant(
    room_code: str,
    nickname: str,
    is_observer: bool,
    participant_secret: str | None = None,
) -> dict[str, str | bool]:
    code = normalize_room_code(room_code)
    nickname = _safe_nickname(nickname)
    participant_id = _participant_id(code, nickname)
    now = _utcnow()

    with get_connection() as conn:
        existing = conn.execute(
            """
            SELECT participant_id, participant_secret
            FROM poker_participants
            WHERE room_code = ? AND lower(nickname) = lower(?)
            """,
            (code, nickname),
        ).fetchone()

        if existing is not None:
            stored_secret = existing["participant_secret"]
            if stored_secret is not None and not _secret_matches(stored_secret, participant_secret):
                raise ParticipantIdentityError("This nickname is already in use in this room. Please choose another nickname.")

            resolved_secret = stored_secret or _generate_participant_secret()
            conn.execute(
                """
                UPDATE poker_participants
                SET participant_secret = ?, is_observer = ?, last_seen_at = ?
                WHERE participant_id = ?
                """,
                (resolved_secret, is_observer, now, existing["participant_id"]),
            )
            return {
                "participant_id": existing["participant_id"],
                "participant_secret": resolved_secret,
                "nickname": nickname,
                "is_observer": is_observer,
            }

        resolved_secret = participant_secret or _generate_participant_secret()
        try:
            conn.execute(
                """
                INSERT INTO poker_participants (
                    participant_id, room_code, nickname, participant_secret,
                    is_observer, is_online, joined_at, last_seen_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    participant_id,
                    code,
                    nickname,
                    resolved_secret,
                    is_observer,
                    False,
                    now,
                    now,
                ),
            )
        except Exception as exc:
            if is_unique_violation(exc, "poker_participants", "nickname"):
                raise ParticipantIdentityError("This nickname is already in use in this room. Please choose another nickname.") from exc
            raise

    return {
        "participant_id": participant_id,
        "participant_secret": resolved_secret,
        "nickname": nickname,
        "is_observer": is_observer,
    }


def ensure_room_record(room_code: str, fail_if_exists: bool = False) -> bool:
    code = normalize_room_code(room_code)
    if not is_valid_room_code(code):
        raise ValueError("Invalid room code.")

    now = _utcnow()
    if fail_if_exists:
        try:
            with get_connection() as conn:
                conn.execute(
                    """
                    INSERT INTO poker_rooms (
                        room_code, round_number, revealed, state_version, created_at, updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (code, 1, False, 0, now, now),
                )
            return True
        except Exception as exc:
            if is_unique_violation(exc, "poker_rooms", "room_code"):
                return False
            raise

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO poker_rooms (
                room_code, round_number, revealed, state_version, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(room_code)
            DO UPDATE SET updated_at = excluded.updated_at
            """,
            (code, 1, False, 0, now, now),
        )
    return True


def _get_room_record(room_code: str) -> Any | None:
    code = normalize_room_code(room_code)
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT room_code, round_number, revealed, state_version
            FROM poker_rooms
            WHERE room_code = ?
            """,
            (code,),
        ).fetchone()


def _persist_room(room: "PokerRoom") -> None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE poker_rooms
            SET round_number = ?, revealed = ?, state_version = ?, updated_at = ?
            WHERE room_code = ?
            """,
            (
                room.round_number,
                room.revealed,
                room.state_version,
                _utcnow(),
                room.room_code,
            ),
        )


def _persist_participant(room_code: str, participant: "ParticipantConnection") -> None:
    now = _utcnow()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO poker_participants (
                participant_id, room_code, nickname, participant_secret,
                is_observer, is_online, joined_at, last_seen_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(participant_id)
            DO UPDATE SET
                nickname = excluded.nickname,
                participant_secret = excluded.participant_secret,
                is_observer = excluded.is_observer,
                is_online = excluded.is_online,
                last_seen_at = excluded.last_seen_at
            """,
            (
                participant.participant_id,
                room_code,
                participant.nickname,
                participant.participant_secret,
                participant.is_observer,
                participant.is_online,
                now,
                now,
            ),
        )


def _persist_vote(room: "PokerRoom", participant_id: str, vote: str) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO poker_votes (
                room_code, participant_id, round_number, vote, updated_at
            )
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(room_code, participant_id, round_number)
            DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at
            """,
            (room.room_code, participant_id, room.round_number, vote, _utcnow()),
        )


def _load_room_from_storage(room_code: str) -> "PokerRoom | None":
    row = _get_room_record(room_code)
    if row is None:
        return None

    room = PokerRoom(
        room_code=row["room_code"],
        round_number=int(row["round_number"]),
        revealed=_as_bool(row["revealed"]),
        state_version=int(row["state_version"]),
    )

    with get_connection() as conn:
        # On process restart there are no live sockets in this process.
        conn.execute(
            "UPDATE poker_participants SET is_online = ? WHERE room_code = ?",
            (False, room.room_code),
        )
        participant_rows = conn.execute(
            """
            SELECT participant_id, nickname, participant_secret, is_observer, is_online
            FROM poker_participants
            WHERE room_code = ?
            ORDER BY joined_at ASC, nickname ASC
            """,
            (room.room_code,),
        ).fetchall()
        vote_rows = conn.execute(
            """
            SELECT participant_id, vote
            FROM poker_votes
            WHERE room_code = ? AND round_number = ?
            """,
            (room.room_code, room.round_number),
        ).fetchall()

    for participant_row in participant_rows:
        participant_id = participant_row["participant_id"]
        room.participants[participant_id] = ParticipantConnection(
            participant_id=participant_id,
            nickname=participant_row["nickname"],
            participant_secret=participant_row["participant_secret"],
            is_observer=_as_bool(participant_row["is_observer"]),
            websocket=None,
            is_online=False,
        )

    room.votes = {row["participant_id"]: row["vote"] for row in vote_rows}
    return room


@dataclass
class ParticipantConnection:
    participant_id: str
    nickname: str
    participant_secret: str | None
    is_observer: bool
    websocket: WebSocket | None
    is_online: bool = True


@dataclass
class PokerRoom:
    room_code: str
    round_number: int = 1
    revealed: bool = False
    state_version: int = 0
    participants: dict[str, ParticipantConnection] = field(default_factory=dict)
    votes: dict[str, str] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


PendingMessage = tuple[str, WebSocket, dict[str, Any]]


class PokerRoomManager:
    def __init__(self) -> None:
        self._rooms: dict[str, PokerRoom] = {}
        self._lock = asyncio.Lock()

    async def get_or_create_room(self, room_code: str) -> PokerRoom:
        code = normalize_room_code(room_code)
        async with self._lock:
            room = self._rooms.get(code)
            if room is not None:
                return room

            room = _load_room_from_storage(code)
            if room is None:
                ensure_room_record(code)
                room = _load_room_from_storage(code)
            if room is None:
                raise RuntimeError("Could not load the room.")

            self._rooms[code] = room
            logger.info("poker_room_loaded room=%s participants=%s", code, len(room.participants))
            return room

    async def connect(
        self,
        room_code: str,
        websocket: WebSocket,
        nickname: str,
        is_observer: bool,
        participant_secret: str | None,
    ) -> tuple[PokerRoom, str]:
        code = normalize_room_code(room_code)
        room = await self.get_or_create_room(code)
        nickname = _safe_nickname(nickname)
        participant_id = _participant_id(code, nickname)
        old_websocket: WebSocket | None = None

        async with room.lock:
            participant = room.participants.get(participant_id)
            if participant is None:
                if not participant_secret:
                    raise ParticipantIdentityError("Invalid room entry. Please return to the lobby and join again.")
                participant = ParticipantConnection(
                    participant_id=participant_id,
                    nickname=nickname,
                    participant_secret=participant_secret,
                    is_observer=is_observer,
                    websocket=websocket,
                    is_online=True,
                )
                room.participants[participant_id] = participant
            else:
                if participant.participant_secret is None and participant_secret:
                    participant.participant_secret = participant_secret
                elif not _secret_matches(participant.participant_secret, participant_secret):
                    raise ParticipantIdentityError("This nickname is already in use in this room. Please choose another nickname.")
                if participant.websocket is not None and participant.websocket is not websocket:
                    old_websocket = participant.websocket
                    logger.info(
                        "websocket_reconnect_replaces_existing room=%s participant=%s nickname=%s",
                        room.room_code,
                        participant_id,
                        nickname,
                    )
                participant.nickname = nickname
                participant.participant_secret = participant_secret
                participant.is_observer = is_observer
                participant.websocket = websocket
                participant.is_online = True

            await websocket.accept()
            _persist_participant(room.room_code, participant)
            room.state_version += 1
            _persist_room(room)
            messages = self._state_messages(room)

        if old_websocket is not None:
            await self._close_socket(old_websocket, code=1000)
        logger.info(
            "websocket_connected room=%s participant=%s nickname=%s observer=%s state_version=%s",
            room.room_code,
            participant_id,
            nickname,
            is_observer,
            room.state_version,
        )
        await self._send_many(room, messages)
        return room, participant_id

    async def disconnect(
        self,
        room: PokerRoom,
        participant_id: str,
        websocket: WebSocket | None = None,
        persist: bool = True,
    ) -> None:
        async with room.lock:
            participant = room.participants.get(participant_id)
            if participant is None:
                return
            if websocket is not None and participant.websocket is not websocket:
                return

            participant.is_online = False
            participant.websocket = None
            if persist:
                try:
                    _persist_participant(room.room_code, participant)
                except DatabaseUnavailableError as exc:
                    logger.warning(
                        "websocket_disconnect_persist_failed room=%s participant=%s error=%s",
                        room.room_code,
                        participant_id,
                        exc,
                    )
            room.state_version += 1
            if persist:
                try:
                    _persist_room(room)
                except DatabaseUnavailableError as exc:
                    logger.warning(
                        "websocket_disconnect_room_persist_failed room=%s participant=%s error=%s",
                        room.room_code,
                        participant_id,
                        exc,
                    )
            messages = self._state_messages(room)

        logger.info(
            "websocket_disconnected room=%s participant=%s persisted=%s state_version=%s",
            room.room_code,
            participant_id,
            persist,
            room.state_version,
        )
        await self._send_many(room, messages)

    async def handle_message(self, room: PokerRoom, participant_id: str, raw_data: str) -> None:
        try:
            payload = json.loads(raw_data)
        except json.JSONDecodeError:
            logger.warning("websocket_invalid_json room=%s participant=%s", room.room_code, participant_id)
            await self._send_error(room, participant_id, "Invalid JSON message.")
            return

        if not isinstance(payload, dict):
            logger.warning("websocket_invalid_payload room=%s participant=%s", room.room_code, participant_id)
            await self._send_error(room, participant_id, "Invalid message.")
            return

        action = payload.get("action")
        if action == "heartbeat":
            await self._send_pong(room, participant_id)
            return
        if action == "state":
            await self._send_state_to_client(room, participant_id)
            return

        if action not in {"vote", "reveal", "new_round"}:
            logger.warning(
                "websocket_unknown_action room=%s participant=%s action=%s",
                room.room_code,
                participant_id,
                action,
            )
            await self._send_error(room, participant_id, "Unknown action.")
            return

        async with room.lock:
            participant = room.participants.get(participant_id)
            if participant is None or not participant.is_online:
                return

            if self._is_stale_version(payload.get("state_version"), room.state_version):
                logger.info(
                    "websocket_stale_state room=%s participant=%s action=%s client_version=%s server_version=%s",
                    room.room_code,
                    participant_id,
                    action,
                    payload.get("state_version"),
                    room.state_version,
                )
                messages = self._messages_for_participants(room, [participant_id])
            else:
                previous_round = room.round_number
                previous_revealed = room.revealed
                previous_state_version = room.state_version
                previous_votes = room.votes.copy()
                try:
                    error_message = self._apply_action(room, participant_id, payload)
                    if error_message is None:
                        room.state_version += 1
                        _persist_room(room)
                except DatabaseUnavailableError:
                    room.round_number = previous_round
                    room.revealed = previous_revealed
                    room.state_version = previous_state_version
                    room.votes = previous_votes
                    logger.warning(
                        "websocket_action_database_unavailable room=%s participant=%s action=%s",
                        room.room_code,
                        participant_id,
                        action,
                    )
                    raise

                if error_message is not None:
                    websocket = participant.websocket
                    messages = (
                        [(participant_id, websocket, {"type": "error", "detail": error_message})]
                        if websocket is not None
                        else []
                    )
                else:
                    messages = self._state_messages(room)

        await self._send_many(room, messages)

    def _apply_action(
        self,
        room: PokerRoom,
        participant_id: str,
        payload: dict[str, Any],
    ) -> str | None:
        participant = room.participants[participant_id]
        action = payload["action"]

        if action == "vote":
            if participant.is_observer:
                return "Observers cannot vote."
            if room.revealed:
                return "This round has already been revealed. Start a new round to vote."
            vote = str(payload.get("vote", "")).strip()
            if vote not in ALLOWED_VOTES:
                return "Invalid vote."
            _persist_vote(room, participant_id, vote)
            room.votes[participant_id] = vote
            return None

        if action == "reveal":
            room.revealed = True
            return None

        if action == "new_round":
            room.round_number += 1
            room.revealed = False
            room.votes.clear()
            return None

        return "Unknown action."

    def _state_messages(self, room: PokerRoom) -> list[PendingMessage]:
        return self._messages_for_participants(
            room,
            [
                participant_id
                for participant_id, participant in room.participants.items()
                if participant.is_online and participant.websocket is not None
            ],
        )

    def _messages_for_participants(
        self,
        room: PokerRoom,
        participant_ids: list[str],
    ) -> list[PendingMessage]:
        messages: list[PendingMessage] = []
        for participant_id in participant_ids:
            participant = room.participants.get(participant_id)
            if participant is None or participant.websocket is None:
                continue
            messages.append(
                (
                    participant_id,
                    participant.websocket,
                    self._build_state(room, participant_id),
                )
            )
        return messages

    def _build_state(self, room: PokerRoom, current_participant_id: str) -> dict[str, Any]:
        current = room.participants[current_participant_id]
        online_voters = [
            participant_id
            for participant_id, participant in room.participants.items()
            if participant.is_online and not participant.is_observer
        ]
        voted_online_voters = [
            participant_id for participant_id in online_voters if participant_id in room.votes
        ]
        average_vote = self._average_vote(room, voted_online_voters) if room.revealed else None

        participants = []
        for participant_id, participant in room.participants.items():
            vote = room.votes.get(participant_id)
            vote_state, vote_display = self._vote_display(room, participant, vote)
            participants.append(
                {
                    "nickname": participant.nickname,
                    "is_you": participant_id == current_participant_id,
                    "is_online": participant.is_online,
                    "is_observer": participant.is_observer,
                    "vote_state": vote_state,
                    "vote_display": vote_display,
                }
            )

        return {
            "type": "state",
            "state_version": room.state_version,
            "round_number": room.round_number,
            "revealed": room.revealed,
            "is_observer": current.is_observer,
            "voted_count": len(voted_online_voters),
            "eligible_voters": len(online_voters),
            "average_vote": average_vote,
            "my_vote": room.votes.get(current_participant_id, ""),
            "participants": participants,
        }

    def _vote_display(
        self,
        room: PokerRoom,
        participant: ParticipantConnection,
        vote: str | None,
    ) -> tuple[str, str]:
        if participant.is_observer:
            return "observer", "Observer"
        if not participant.is_online:
            return "offline", "Offline"
        if room.revealed and vote is not None:
            return "revealed", vote
        if vote is not None:
            return "voted", "Voted"
        return "waiting", "Waiting"

    def _average_vote(self, room: PokerRoom, participant_ids: list[str]) -> float | None:
        numeric_votes: list[float] = []
        for participant_id in participant_ids:
            vote = room.votes.get(participant_id)
            if vote is None:
                continue
            try:
                numeric_votes.append(float(vote))
            except ValueError:
                continue
        if not numeric_votes:
            return None
        return sum(numeric_votes) / len(numeric_votes)

    async def _send_state_to_client(self, room: PokerRoom, participant_id: str) -> None:
        async with room.lock:
            messages = self._messages_for_participants(room, [participant_id])
        await self._send_many(room, messages)

    async def _send_pong(self, room: PokerRoom, participant_id: str) -> None:
        async with room.lock:
            participant = room.participants.get(participant_id)
            if participant is None or participant.websocket is None:
                return
            try:
                _persist_participant(room.room_code, participant)
            except DatabaseUnavailableError as exc:
                logger.warning(
                    "websocket_heartbeat_persist_failed room=%s participant=%s error=%s",
                    room.room_code,
                    participant_id,
                    exc,
                )
            message = {"type": "pong", "state_version": room.state_version}
            websocket = participant.websocket
        success = await self._send_json(websocket, message)
        if not success:
            await self.disconnect(room, participant_id, websocket)

    async def _send_error(self, room: PokerRoom, participant_id: str, detail: str) -> None:
        async with room.lock:
            participant = room.participants.get(participant_id)
            if participant is None or participant.websocket is None:
                return
            websocket = participant.websocket
        success = await self._send_json(websocket, {"type": "error", "detail": detail})
        if not success:
            await self.disconnect(room, participant_id, websocket)

    async def _send_many(self, room: PokerRoom, messages: list[PendingMessage]) -> None:
        failed: list[tuple[str, WebSocket]] = []
        for participant_id, websocket, message in messages:
            if not await self._send_json(websocket, message):
                failed.append((participant_id, websocket))

        if not failed:
            return

        async with room.lock:
            changed = False
            for participant_id, websocket in failed:
                participant = room.participants.get(participant_id)
                if (
                    participant is None
                    or participant.websocket is not websocket
                    or not participant.is_online
                ):
                    continue
                participant.is_online = False
                participant.websocket = None
                try:
                    _persist_participant(room.room_code, participant)
                except DatabaseUnavailableError as exc:
                    logger.warning(
                        "websocket_send_failure_persist_failed room=%s participant=%s error=%s",
                        room.room_code,
                        participant_id,
                        exc,
                    )
                changed = True

            if not changed:
                return

            room.state_version += 1
            try:
                _persist_room(room)
            except DatabaseUnavailableError as exc:
                logger.warning(
                    "websocket_send_failure_room_persist_failed room=%s error=%s",
                    room.room_code,
                    exc,
                )
            followup_messages = self._state_messages(room)

        await self._send_many(room, followup_messages)

    async def _send_json(self, websocket: WebSocket, message: dict[str, Any]) -> bool:
        if websocket.application_state != WebSocketState.CONNECTED:
            return False
        try:
            await websocket.send_json(message)
            return True
        except (RuntimeError, WebSocketDisconnect):
            logger.warning("websocket_send_failed message_type=%s", message.get("type"))
            return False

    async def _close_socket(self, websocket: WebSocket, code: int) -> None:
        if websocket.application_state != WebSocketState.CONNECTED:
            return
        try:
            await websocket.close(code=code)
        except RuntimeError:
            pass

    def _is_stale_version(self, incoming_version: Any, current_version: int) -> bool:
        if incoming_version is None:
            return False
        try:
            return int(incoming_version) < current_version
        except (TypeError, ValueError):
            return True

    def _safe_nickname(self, nickname: str) -> str:
        nickname = nickname.strip()
        if not nickname:
            return "Anonymous"
        return nickname[:60]


poker_manager = PokerRoomManager()
