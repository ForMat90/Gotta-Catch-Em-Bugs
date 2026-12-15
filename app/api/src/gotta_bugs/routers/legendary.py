from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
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


def _iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _windows_on(day: datetime) -> list[tuple[datetime, datetime]]:
    """The hunt windows of the given local day, in order."""
    out = []
    for part in get_settings().event_windows.split(","):
        a, b = (x.strip() for x in part.split("-"))
        (ah, am), (bh, bm) = (map(int, a.split(":")), map(int, b.split(":")))
        out.append((day.replace(hour=ah, minute=am, second=0, microsecond=0),
                    day.replace(hour=bh, minute=bm, second=0, microsecond=0)))
    return sorted(out)


def current_event() -> tuple[bool, str, dict]:
    """Several windows a day: each window is its own event (one winner, one attempt each)."""
    cfg = get_settings()
    local = datetime.now(ZoneInfo(cfg.event_timezone))
    today = _windows_on(local)
    current = next((w for w in today if w[0] <= local < w[1]), None)
    upcoming = current or next((w for w in today if w[0] > local), None) \
        or _windows_on(local + timedelta(days=1))[0]
    start, end = upcoming
    s = _settings()
    window = {"timezone": cfg.event_timezone, "opens_at": _iso(start), "closes_at": _iso(end), "mode": s["mode"],
              "windows": [{"opens_at": _iso(a), "closes_at": _iso(b)} for a, b in today]}
    if s["mode"] == "open":
        return True, s["manual_event"], window
    if s["mode"] == "closed":
        return False, s["manual_event"], window
    return current is not None, start.strftime("%Y-%m-%d-%H%M"), window


def winners_of(event_id: str) -> list[dict]:
    return get_db().legendary_winners.find({"event_id": event_id}, sort=[("at", 1)])


@router.get("", summary="Stato della Caccia all'Heisenbug (orari, vincitori, il tuo tentativo)")
def status(trainer: dict = Depends(current_trainer)) -> dict:
    is_open, event_id, window = current_event()
    attempted = get_db().legendary_attempts.find_one({"event_id": event_id, "trainer_id": trainer["_id"]}) is not None
    return {"open": is_open, "event_id": event_id, **window,
            "species": species_ref(data.BUGDEX[data.LEGENDARY_SPECIES_ID]),
            "winners": [w["name"] for w in winners_of(event_id)], "you_attempted": attempted,
            "last_winner": next(({"name": w["name"], "at": _iso(w["at"] if w["at"].tzinfo else w["at"].replace(tzinfo=timezone.utc))} for w in
                                 get_db().legendary_winners.find({}, sort=[("at", -1)], limit=1)), None)}


@router.post("/attempt", summary="Un tentativo a testa durante l'evento: il primo che arriva cattura Heisenbug")
def attempt(trainer: dict = Depends(current_trainer)):
    db = get_db()
    is_open, event_id, _ = current_event()
    if not is_open:
        raise GameError(403, "EVENT_CLOSED", "La Caccia all'Heisenbug è chiusa: torna durante l'orario dell'evento.")
    if db.legendary_attempts.find_one({"event_id": event_id, "trainer_id": trainer["_id"]}):
        raise GameError(409, "ALREADY_ATTEMPTED", "Hai già fatto il tuo tentativo per questo evento.")
    if db.legendary_winners.find_one({"trainer_id": trainer["_id"]}):
        raise GameError(409, "ALREADY_CAUGHT", "Hai già catturato Heisenbug: lascia la possibilità agli altri!")
    to_centro = ensure_room(trainer)
    taken = winners_of(event_id)
    if taken:
        db.legendary_attempts.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "at": now()})
        return {"caught": False, "message": f"Troppo tardi: Heisenbug è già stato catturato da {taken[0]['name']}."}
    time.sleep(0.2)
    db.legendary_attempts.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "at": now()})
    db.legendary_winners.insert_one({"event_id": event_id, "trainer_id": trainer["_id"], "name": trainer["name"], "at": now()})
    add_bugmon(trainer["_id"], data.LEGENDARY_SPECIES_ID, LEGENDARY_LEVEL, stored=to_centro)
    add_points(trainer["_id"], data.POINTS_LEGENDARY)
    return JSONResponse(status_code=201, content={"caught": True, "message": "Ce l'hai fatta: Heisenbug è tuo!"})
