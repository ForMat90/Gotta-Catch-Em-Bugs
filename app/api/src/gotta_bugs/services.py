"""Shared helpers for trainers and their Bugmon."""

from __future__ import annotations

from datetime import datetime, timezone

from bson import ObjectId

from .db import get_db, sid
from .errors import GameError
from .game import data, engine

SQUADS: dict[str, str] = {
    "robot": "Robot Framework",
    "playwright": "Playwright",
    "performance": "k6 / JMeter",
}


def now() -> datetime:
    return datetime.now(timezone.utc)


def level_of(b: dict) -> int:
    return engine.level_for_xp(b["base_level"], b.get("xp", 0))


def species_ref(s: data.Species) -> dict:
    return {"id": s.id, "slug": s.slug, "name": s.name, "type": s.type.value, "rarity": s.rarity.value, "color": s.color}


def bugmon_out(b: dict) -> dict:
    s = data.BUGDEX[b["species_id"]]
    level = level_of(b)
    stats = engine.stats_for(s, level, b.get("power", 1))
    if s.type == data.BugType.MEMORY:
        stats["hp"] -= level * 8
    return {
        "id": sid(b["_id"]),
        "species": species_ref(s),
        "nickname": b.get("nickname"),
        "level": level,
        "xp": b.get("xp", 0),
        "stats": stats,
        "moves": list(s.moves),
        "caught_at": b.get("caught_at"),
        "outfit": {"hat": list((b.get("outfit") or {}).get("hat") or []), "scarf": (b.get("outfit") or {}).get("scarf"), "bag": (b.get("outfit") or {}).get("bag")},
    }


def public_trainer(t: dict) -> dict:
    return {
        "id": sid(t["_id"]),
        "email": t.get("email"),
        "name": t.get("name"),
        "squad": t.get("squad"),
        "role": t.get("role", "trainer"),
        "points": t.get("points", 0),
        "wins": t.get("wins", 0),
        "losses": t.get("losses", 0),
        "team_size": len(t.get("bugmon_ids", [])),
        "bugmon_ids": [sid(x) for x in t.get("bugmon_ids", [])],
        "created_at": t.get("created_at"),
    }


def in_team(owner) -> dict:
    """Filter for the Bugmon in the team: everything the trainer owns except what waits in the Centro Bugmon."""
    return {"owner_id": owner, "stored": {"$ne": True}}


def team_of(trainer_id: ObjectId) -> list[dict]:
    return get_db().bugmons.find(in_team(trainer_id), sort=[("caught_at", 1), ("_id", 1)])


def team_size(trainer_id: ObjectId) -> int:
    return get_db().bugmons.count(in_team(trainer_id))


def centro_of(trainer_id: ObjectId) -> list[dict]:
    return get_db().bugmons.find({"owner_id": trainer_id, "stored": True}, sort=[("caught_at", 1), ("_id", 1)])


def centro_size(trainer_id: ObjectId) -> int:
    return get_db().bugmons.count({"owner_id": trainer_id, "stored": True})


def ensure_room(trainer: dict) -> bool:
    """Where a new Bugmon goes: False = in the team, True = in the Centro Bugmon (team full)."""
    if team_size(trainer["_id"]) > data.TEAM_MAX_SIZE:
        if centro_size(trainer["_id"]) >= data.CENTRO_MAX_SIZE:
            raise GameError(409, "TEAM_FULL", "Team e Centro Bugmon sono pieni: liberane uno prima.")
        return True
    return False


def add_bugmon(trainer_id: ObjectId, species_id: int, level: int, stored: bool = False) -> dict:
    db = get_db()
    doc = {"owner_id": trainer_id, "species_id": species_id, "base_level": level, "xp": 0,
           "nickname": None, "caught_at": now()}
    if stored:
        doc["stored"] = True
    doc["_id"] = db.bugmons.insert_one(doc)
    db.trainers.update_one({"_id": trainer_id}, {"$push": {"bugmon_ids": doc["_id"]}})
    return doc


def remove_bugmon(b: dict) -> None:
    db = get_db()
    db.bugmons.delete_one({"_id": b["_id"]})
    db.trainers.update_one({"_id": b["owner_id"]}, {"$pull": {"bugmon_ids": b["_id"]}})


def own_bugmon(trainer: dict, bugmon_id: str, centro: bool = False) -> dict:
    """One of the trainer's Bugmon. Those in the Centro Bugmon only count when centro=True."""
    from .db import oid

    b = get_db().bugmons.find_one({"_id": oid(bugmon_id, "BUGMON")})
    if b is None or b["owner_id"] != trainer["_id"]:
        raise GameError(404, "BUGMON_NOT_FOUND", "Questo Bugmon non è nel tuo team.")
    if b.get("stored") and not centro:
        raise GameError(409, "BUGMON_IN_CENTRO", "Questo Bugmon è nel Centro Bugmon: riportalo in squadra.")
    return b


def strongest(trainer_id: ObjectId) -> dict | None:
    team = team_of(trainer_id)
    return max(team, key=lambda b: (level_of(b), b.get("xp", 0)), default=None)


def add_team_xp(trainer: dict, amount: int) -> None:
    """Every Bugmon in the trainer's team gains XP (one single query). The game's own trainers never level up."""
    if amount and not trainer.get("system"):
        get_db().bugmons.update_many(in_team(trainer["_id"]), {"$inc": {"xp": amount}})


def add_points(trainer_id: ObjectId, points: int = 0, wins: int = 0, losses: int = 0) -> None:
    get_db().trainers.update_one({"_id": trainer_id}, {"$inc": {"points": points, "wins": wins, "losses": losses}})
