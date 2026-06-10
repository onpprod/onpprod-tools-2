from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class UserPublic(BaseModel):
    id: int
    username: str
    email: str


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=1, max_length=1024)


class RegisterRequest(BaseModel):
    username: str = Field(min_length=1, max_length=150)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=1024)


class PokerRoomRequest(BaseModel):
    nickname: str = Field(min_length=1, max_length=60)
    is_observer: bool = False
    participant_secret: str | None = Field(default=None, max_length=128)


VoteState = Literal["waiting", "voted", "revealed", "offline", "observer"]
