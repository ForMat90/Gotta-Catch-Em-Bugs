from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from ..db import get_db
from ..errors import GameError
from ..security import current_trainer
from ..services import bugmon_out, own_bugmon, remove_bugmon, team_of, team_size

router = APIRouter(prefix="/team", tags=["team"])

NICKNAME_PREVIEW = 10


class NicknameIn(BaseModel):
    nickname: str | None = Field(default=None, max_length=32)


@router.get("", summary="Il tuo team (massimo 6)")
def get_team(trainer: dict = Depends(current_trainer)) -> list[dict]:
    return [bugmon_out(b) for b in team_of(trainer["_id"])]


@router.get("/{bugmon_id}", summary="Un Bugmon del tuo team")
def get_bugmon(bugmon_id: str, trainer: dict = Depends(current_trainer)) -> dict:
    return bugmon_out(own_bugmon(trainer, bugmon_id))


@router.patch("/{bugmon_id}", summary="Dai (o togli) un soprannome")
def rename(bugmon_id: str, body: NicknameIn, trainer: dict = Depends(current_trainer)) -> dict:
    b = own_bugmon(trainer, bugmon_id)
    nickname = body.nickname.strip()[:NICKNAME_PREVIEW].rstrip() if body.nickname and body.nickname.strip() else None
    get_db().bugmons.update_one({"_id": b["_id"]}, {"$set": {"nickname": nickname}})
    b["nickname"] = nickname
    return bugmon_out(b)


@router.delete("/{bugmon_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Libera un Bugmon")
def release(bugmon_id: str, trainer: dict = Depends(current_trainer)) -> None:
    b = own_bugmon(trainer, bugmon_id)
    if team_size(trainer["_id"]) <= 1:
        raise GameError(409, "LAST_BUGMON", "Non puoi liberare il tuo ultimo Bugmon.")
    remove_bugmon(b)
