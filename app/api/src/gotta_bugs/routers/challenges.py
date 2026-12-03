from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel

from .. import metrics
from ..db import get_db, oid, sid
from ..errors import GameError
from ..game import data, engine
from ..security import current_trainer
from ..services import add_points, level_of, now, own_bugmon, species_ref, strongest

router = APIRouter(tags=["challenges"])

MISSIONS = {
    "frank": {
        "id": "frank",
        "name": "Frank_il_Balordo",
        "description": "Frank gira per il codice con un Deadlock addestrato. Battilo e prendi 30 punti.",
        "species_id": 6,
        "level": 8,
        "reward_points": 30,
    },
}


class ChallengeIn(BaseModel):
    opponent_id: str
    bugmon_id: str


class MissionFightIn(BaseModel):
    bugmon_id: str


def _side(b: dict, owner_name: str) -> dict:
    s = data.BUGDEX[b["species_id"]]
    return {"name": b.get("nickname") or s.name, "species": species_ref(s), "level": level_of(b), "trainer": owner_name}


def _fight(mine: dict, theirs_species: data.Species, theirs_level: int, seed: str) -> tuple[bool, int, list]:
    a = engine.Combatant.build(data.BUGDEX[mine["species_id"]], level_of(mine), name="A")
    b = engine.Combatant.build(theirs_species, theirs_level, name="B")
    result = engine.simulate(a, b, seed)
    log = [asdict(h) for h in result.log]
    return result.winner == "A", result.turns, log


def challenge_out(c: dict) -> dict:
    return {
        "id": sid(c["_id"]), "challenger": c["challenger"], "opponent": c["opponent"],
        "winner_id": sid(c["winner_id"]), "winner_name": c["winner_name"], "loser_name": c["loser_name"],
        "turns": c["turns"], "log": c["log"], "created_at": c["created_at"],
    }


@router.get("/opponents", summary="Gli altri allenatori con la loro squadra attuale")
def opponents(trainer: dict = Depends(current_trainer)) -> list[dict]:
    db = get_db()
    result = []
    for t in db.trainers.find({"role": "trainer", "squad": {"$ne": "loadtest"}}, sort=[("name", 1)]):
        if t["_id"] == trainer["_id"]:
            continue
        team = db.bugmons.find({"owner_id": t["_id"]}, sort=[("caught_at", 1)])
        result.append({
            "id": sid(t["_id"]), "name": t["name"], "wins": t.get("wins", 0), "losses": t.get("losses", 0),
            "team": [{"species": species_ref(data.BUGDEX[b["species_id"]]), "nickname": b.get("nickname"),
                      "level": b["base_level"]} for b in team],
        })
    return result


@router.post("/challenges", status_code=status.HTTP_201_CREATED,
             summary="Sfida un allenatore: si combatte subito contro il Bugmon più forte della sua squadra attuale")
def create_challenge(body: ChallengeIn, trainer: dict = Depends(current_trainer)) -> dict:
    if metrics.active("POST /api/challenges") > 10:
        raise GameError(503, "ARENA_FULL", "Arena piena, riprova più tardi.")
    db = get_db()
    opponent = db.trainers.find_one({"_id": oid(body.opponent_id, "TRAINER")})
    if opponent is None or opponent.get("role") != "trainer":
        raise GameError(404, "TRAINER_NOT_FOUND", "Allenatore non trovato.")
    if opponent["_id"] == trainer["_id"]:
        raise GameError(422, "SELF_CHALLENGE", "Non puoi sfidare te stesso.")
    mine = own_bugmon(trainer, body.bugmon_id)
    theirs = strongest(opponent["_id"])
    if theirs is None:
        raise GameError(409, "NO_BUGMON", "L'avversario non ha Bugmon.")

    seed = f"{mine['_id']}:{theirs['_id']}:{now().timestamp()}"
    won, turns, log = _fight(mine, data.BUGDEX[theirs["species_id"]], level_of(theirs), seed)
    winner, loser = (trainer, opponent) if won else (opponent, trainer)
    winner_bugmon = mine if won else theirs
    db.bugmons.update_one({"_id": winner_bugmon["_id"]}, {"$inc": {"xp": data.XP_PER_WIN}})
    add_points(winner["_id"], data.POINTS_WIN, wins=1)
    add_points(loser["_id"], losses=1)
    c = {"kind": "pvp", "challenger_id": trainer["_id"], "opponent_id": opponent["_id"],
         "challenger": _side(mine, trainer["name"]), "opponent": _side(theirs, opponent["name"]),
         "winner_id": winner["_id"], "winner_name": winner["name"], "loser_name": loser["name"],
         "turns": turns, "log": log, "created_at": now()}
    c["_id"] = db.challenges.insert_one(c)
    return challenge_out(c)


@router.get("/challenges", summary="Lo storico delle tue sfide (fatte e ricevute)")
def list_challenges(trainer: dict = Depends(current_trainer)) -> list[dict]:
    rows = get_db().challenges.find({"$or": [{"challenger_id": trainer["_id"]}, {"opponent_id": trainer["_id"]}]},
                                    sort=[("created_at", -1)], limit=30)
    return [challenge_out(c) for c in rows]


def _mission(mission_id: str) -> dict:
    m = MISSIONS.get(mission_id)
    if m is None:
        raise GameError(404, "MISSION_NOT_FOUND", "Missione non trovata.")
    return m


@router.get("/missions", tags=["missions"], summary="Le missioni contro gli avversari speciali")
def list_missions(trainer: dict = Depends(current_trainer)) -> list[dict]:
    done = set(trainer.get("missions_done", []))
    return [{**{k: v for k, v in m.items() if k != "species_id"},
             "bugmon": {"species": species_ref(data.BUGDEX[m["species_id"]]), "level": m["level"]},
             "completed": m["id"] in done} for m in MISSIONS.values()]


@router.post("/missions/{mission_id}/fight", tags=["missions"], summary="Combatti contro l'avversario della missione")
def fight_mission(mission_id: str, body: MissionFightIn, trainer: dict = Depends(current_trainer)) -> dict:
    m = _mission(mission_id)
    mine = own_bugmon(trainer, body.bugmon_id)
    won, turns, log = _fight(mine, data.BUGDEX[m["species_id"]], m["level"], f"{mission_id}:{mine['_id']}:{now().timestamp()}")
    db = get_db()
    if won:
        db.bugmons.update_one({"_id": mine["_id"]}, {"$inc": {"xp": data.XP_PER_WIN}})
        first = mission_id not in trainer.get("missions_done", [])
        add_points(trainer["_id"], m["reward_points"] if first else 0, wins=1)
        db.trainers.update_one({"_id": trainer["_id"]}, {"$addToSet": {"missions_done": mission_id}})
    else:
        add_points(trainer["_id"], losses=1)
    return {"mission": m["id"], "won": won, "turns": turns, "log": log,
            "message": f"Hai battuto {m['name']}!" if won else f"{m['name']} ti ha battuto."}


@router.post("/missions/{mission_id}/flee", tags=["missions"], summary="Scappa dalla missione")
def flee_mission(mission_id: str, _: dict = Depends(current_trainer)) -> dict:
    m = _mission(mission_id)
    return {"mission": m["id"], "message": f"Sei scappato da {m['name']}. Potrai riprovare quando vuoi."}
