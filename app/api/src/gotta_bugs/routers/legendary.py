from __future__ import annotations

import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..config import get_settings
from ..db import get_db
from ..errors import GameError
from ..game import data
from ..security import current_trainer
from ..services import add_bugmon, add_points, ensure_room, now, species_ref

router = APIRouter(prefix="/legendary", tags=["legendary"])

LEGENDARY_LEVEL = 40


def _settings() -> dict:
    return get_db().settings.find_one({"_id": "legendary"}) or {"mode": "auto", "manual_event": "manual-0"}


def current_event() -> tuple[bool, str, dict]:
    cfg = get_settings()
    tz = ZoneInfo(cfg.event_timezone)
    local = datetime.now(tz)
    start = local.replace(hour=cfg.event_start_hour, minute=0, second=0, microsecond=0)
    end = local.replace(hour=cfg.event_end_hour, minute=0, second=0, microsecond=0)
    s = _settings()
    window = {"start_hour": cfg.event_start_hour, "end_hour": cfg.event_end_hour, "timezone": cfg.event_timezone,
              "opens_at": start.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
              "closes_at": end.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"), "mode": s["mode"]}
    if s["mode"] == "open":
        return True, s["manual_event"], window
    if s["mode"] == "closed":
        return False, s["manual_event"], window
    return start <= local < end, local.strftime("%Y-%m-%d"), window


def winners_of(event_id: str) -> list[dict]:
    return get_db().legendary_winners.find({"event_id": event_id}, sort=[("at", 1)])


@router.get("", summary="Stato della Caccia all'Heisenbug (orari, vincitori, il tuo tentativo)")
def status(trainer: dict = Depends(current_trainer)) -> dict:
    is_open, event_id, window = current_event()
    attempted = get_db().legendary_attempts.find_one({"event_id": event_id, "trainer_id": trainer["_id"]}) is not None
    return {"open": is_open, "event_id": event_id, **window,
            "species": species_ref(data.BUGDEX[data.LEGENDARY_SPECIES_ID]),
            "winners": [w["name"] for w in winners_of(event_id)], "you_attempted": attempted}


@router.post("/attempt", summary="Un tentativo a testa durante l'evento: il primo che arriva cattura Heisenbug")
def attempt(trainer: dict = Depends(current_trainer)):
    db = get_db()
    is_open, event_id, _ = current_event()
    if not is_open:
        raise GameError(403, "EVENT_CLOSED", "La Caccia all'Heisenbug è chiusa: torna durante l'orario dell'evento.")
    if db.legendary_attempts.find_one({"event_id": event_id, "trainer_id": trainer["_id"]}):
        raise GameError(409, "ALREADY_ATTEMPTED", "Hai già fatto il tuo tentativo per questo evento.")
    ensure_room(trainer)
    taken = winners_of(event_id)
    if taken:
        db.legendary_attempts.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "at": now()})
        return {"caught": False, "message": f"Troppo tardi: Heisenbug è già stato catturato da {taken[0]['name']}."}
    time.sleep(0.2)
    db.legendary_attempts.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "at": now()})
    db.legendary_winners.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "name": trainer["name"], "at": now()})
    add_bugmon(trainer["_id"], data.LEGENDARY_SPECIES_ID, LEGENDARY_LEVEL)
    add_points(trainer["_id"], data.POINTS_LEGENDARY)
    return JSONResponse(status_code=201, content={"caught": True, "message": "Ce l'hai fatta: Heisenbug è tuo!"})
