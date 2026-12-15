from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ..db import get_db
from ..errors import GameError
from ..game import data
from ..security import current_trainer
from ..services import bugmon_out, centro_of, centro_size, own_bugmon, team_of, team_size

router = APIRouter(prefix="/centro", tags=["centro"])


class MoveIn(BaseModel):
    bugmon_id: str
    to: Literal["team", "centro"]
    swap_with: str | None = None  # a Bugmon on the other side: the two change places


def centro_out(trainer: dict) -> dict:
    return {"team": [bugmon_out(b) for b in team_of(trainer["_id"])],
            "centro": [bugmon_out(b) for b in centro_of(trainer["_id"])],
            "team_max": data.TEAM_MAX_SIZE, "centro_max": data.CENTRO_MAX_SIZE}


@router.get("", summary="Il Centro Bugmon: la tua squadra e i Bugmon depositati")
def get_centro(trainer: dict = Depends(current_trainer)) -> dict:
    return centro_out(trainer)


@router.post("/move", summary="Sposta un Bugmon tra la squadra e il Centro (o scambiane due)")
def move(body: MoveIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    b = own_bugmon(trainer, body.bugmon_id, centro=True)
    to_centro = body.to == "centro"
    if bool(b.get("stored")) == to_centro:
        return centro_out(trainer)  # already there
    if body.swap_with:
        other = own_bugmon(trainer, body.swap_with, centro=True)
        if bool(other.get("stored")) != to_centro:
            raise GameError(422, "SAME_SIDE", "Per uno scambio scegli un Bugmon dall'altra parte.")
        db.bugmons.update_one({"_id": other["_id"]}, {"$set": {"stored": not to_centro}})
    elif to_centro:
        if team_size(trainer["_id"]) <= 1:
            raise GameError(409, "LAST_BUGMON", "Serve almeno un Bugmon in squadra.")
        if centro_size(trainer["_id"]) >= data.CENTRO_MAX_SIZE:
            raise GameError(409, "CENTRO_FULL", f"Il Centro Bugmon ha già {data.CENTRO_MAX_SIZE} Bugmon.")
    elif team_size(trainer["_id"]) >= data.TEAM_MAX_SIZE:
        raise GameError(409, "TEAM_FULL", f"La squadra ha già {data.TEAM_MAX_SIZE} Bugmon: scambiane uno.")
    db.bugmons.update_one({"_id": b["_id"]}, {"$set": {"stored": to_centro}})
    return centro_out(trainer)
