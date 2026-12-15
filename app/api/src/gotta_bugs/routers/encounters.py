from __future__ import annotations

import secrets
import time
from typing import Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from .. import metrics
from ..db import get_db, oid, sid
from ..errors import GameError
from ..game import data, engine
from ..security import current_trainer
from ..services import add_bugmon, add_points, bugmon_out, ensure_room, now, species_ref

router = APIRouter(prefix="/encounters", tags=["encounters"])


class EncounterIn(BaseModel):
    type: data.BugType | None = Field(default=None, description="Zona di caccia: cerca solo Bugmon di questo tipo. Vuoto = ovunque.")
    seed: str | None = Field(default=None, max_length=64,
                             description="Per i test: stesso seed (e stessa zona) = stesso incontro. Vuoto = casuale.")


class CatchIn(BaseModel):
    ball: Literal["net", "debugger"] = "net"


def encounter_out(e: dict) -> dict:
    s = data.BUGDEX[e["species_id"]]
    return {
        "id": sid(e["_id"]), "species": species_ref(s), "level": e["level"], "seed": e["seed"],
        "status": e["status"], "attempts": e["attempts"],
        "attempts_left": max(0, data.MAX_CATCH_ATTEMPTS - e["attempts"]),
        "catch_chance": {ball: engine.catch_chance(s, e["level"], ball) for ball in data.BALLS},
    }


def own_encounter(trainer: dict, encounter_id: str) -> dict:
    e = get_db().encounters.find_one({"_id": oid(encounter_id, "ENCOUNTER")})
    if e is None or e["trainer_id"] != trainer["_id"]:
        raise GameError(404, "ENCOUNTER_NOT_FOUND", "Incontro non trovato.")
    return e


_recent: list[dict] = []
_untouched: dict = {}

SWARM = {"id": 0, "slug": "swarm", "name": "Sciame di bug", "type": "CHAOS", "rarity": "COMMON", "color": "#e11d48"}


def _swarm(trainer: dict) -> dict | None:
    """Encounters abandoned one after another without a single throw."""
    last = get_db().encounters.find_one({"trainer_id": trainer["_id"]}, sort=[("created_at", -1)])
    streak = _untouched.get(trainer["_id"], 0)
    streak = streak + 1 if last and last["attempts"] == 0 and (now() - last["created_at"]).total_seconds() < 30 else 0
    _untouched[trainer["_id"]] = streak
    if streak < 10:
        return None
    _untouched[trainer["_id"]] = 0
    return {"id": None, "species": SWARM, "level": 0, "seed": None, "status": "SWARM", "attempts": 0, "attempts_left": 0,
            "catch_chance": {"net": 0, "debugger": 0}, "message": "Ci hai beccato! 🐛🐛🐛"}


@router.post("", status_code=status.HTTP_201_CREATED, summary="Cerca un Bugmon selvatico (stesso seed = stesso incontro)")
def start_encounter(body: EncounterIn | None = None, trainer: dict = Depends(current_trainer)) -> dict:
    swarm = _swarm(trainer)
    if swarm:
        return swarm
    bug_type = body.type if body else None
    seed = (body.seed if body and body.seed else None) or secrets.token_hex(8)
    rng = engine.rng_for(seed, "encounter")
    species = engine.roll_species(rng, bug_type)
    e = {"trainer_id": trainer["_id"], "species_id": species.id, "level": engine.roll_level(rng), "seed": seed,
         "attempts": 0, "status": "OPEN", "created_at": now()}
    e["_id"] = get_db().encounters.insert_one(e)
    _recent.append(e)
    del _recent[:-20]
    if metrics.active("POST /api/encounters") > 8 and len(_recent) > 1:
        return encounter_out(_recent[-2])
    return encounter_out(e)


@router.get("/{encounter_id}", summary="Stato di un incontro")
def get_encounter(encounter_id: str, trainer: dict = Depends(current_trainer)) -> dict:
    return encounter_out(own_encounter(trainer, encounter_id))


@router.post("/{encounter_id}/catch", summary="Lancia una rete o un debugger")
def catch(encounter_id: str, body: CatchIn | None = None, trainer: dict = Depends(current_trainer)) -> dict:
    body = body or CatchIn()
    db = get_db()
    e = own_encounter(trainer, encounter_id)
    if e["status"] != "OPEN":
        raise GameError(409, "ENCOUNTER_CLOSED", f"L'incontro è chiuso ({e['status']}).")
    to_centro = ensure_room(trainer)

    species = data.BUGDEX[e["species_id"]]
    attempt = e["attempts"] + 1
    caught = engine.catch_roll(e["seed"], attempt, engine.catch_chance(species, e["level"], body.ball))
    time.sleep(0.05)
    left = data.MAX_CATCH_ATTEMPTS - attempt
    bugmon = None
    if caught:
        new_status = "CAUGHT"
        if metrics.active("POST /api/encounters/{id}/catch") <= 8:
            bugmon = add_bugmon(trainer["_id"], species.id, e["level"], stored=to_centro)
        else:
            bugmon = {"_id": None, "species_id": species.id, "base_level": e["level"], "xp": 0}
        add_points(trainer["_id"], data.POINTS_CATCH)
        message = (f"Preso! {species.name} (Lv. {data.STARTER_LEVEL}) è andato nel Centro Bugmon: il team è pieno." if to_centro else
                   f"Preso! {species.name} (Lv. {data.STARTER_LEVEL}) è entrato nel tuo team.")
    elif left <= 0:
        new_status = "FLED"
        message = f"{species.name} è scappato."
    else:
        new_status = "OPEN"
        message = f"{species.name} si è liberato! Tentativi rimasti: {left}."
    db.encounters.update_one({"_id": e["_id"]}, {"$set": {"attempts": attempt, "status": new_status}})
    return {"caught": caught, "status": new_status, "attempts_left": max(left, 0), "message": message,
            "bugmon": bugmon_out(bugmon) if bugmon else None}
