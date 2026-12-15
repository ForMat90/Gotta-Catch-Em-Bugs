from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel

from .. import metrics
from ..db import get_db, oid, sid
from ..errors import GameError
from ..game import data, engine
from ..security import current_trainer
from ..services import add_points, add_team_xp, in_team, level_of, now, own_bugmon, species_ref

router = APIRouter(tags=["challenges"])

MISSIONS = {
    "frank": {
        "id": "frank",
        "name": "Frank il Balordo",
        "description": "Frank gira per il codice con un Deadlock addestrato. Battilo e prendi 30 punti.",
        "species_id": 6,
        "level": 8,
        "first_level": 40,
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
    a = engine.Combatant.build(data.BUGDEX[mine["species_id"]], level_of(mine), name="A", power=mine.get("power", 1))
    b = engine.Combatant.build(theirs_species, theirs_level, name="B")
    result = engine.simulate(a, b, seed)
    log = [asdict(h) for h in result.log]
    return result.winner == "A", result.turns, log


def challenge_out(c: dict) -> dict:
    return {
        "id": sid(c["_id"]), "challenger": c["challenger"], "opponent": c["opponent"],
        "winner_id": sid(c["winner_id"]), "winner_name": c["winner_name"], "loser_name": c["loser_name"],
        "opponent_preset": bool(c.get("opponent_preset")),
        "turns": c["turns"], "log": c["log"], "rounds": c.get("rounds", []),
        "team_size": c.get("team_size"), "knocked_out": c.get("knocked_out"), "created_at": c["created_at"],
    }


@router.get("/opponents", summary="Gli altri allenatori con la loro squadra attuale")
def opponents(trainer: dict = Depends(current_trainer)) -> list[dict]:
    db = get_db()
    result = []
    trainers = [t for t in db.trainers.find({"role": "trainer", "squad": {"$ne": "loadtest"}}, sort=[("name", 1)])
                if t["_id"] != trainer["_id"]]
    # One query for every team (not one per trainer): the database may be far from the server.
    teams: dict = {}
    for b in db.bugmons.find(in_team({"$in": [t["_id"] for t in trainers]}), sort=[("caught_at", 1)]):
        teams.setdefault(b["owner_id"], []).append(b)
    for t in trainers:
        team = teams.get(t["_id"], [])
        result.append({
            "id": sid(t["_id"]), "name": t["name"], "wins": t.get("wins", 0), "losses": t.get("losses", 0),
            "preset": bool(t.get("system")), "bully": bool(t.get("bully")),
            "team": [{"species": species_ref(data.BUGDEX[b["species_id"]]), "nickname": b.get("nickname"),
                      "level": b["base_level"]} for b in team],
        })
    return result


def _team_fight(mine: list[dict], theirs: list[dict], seed: str) -> dict:
    """Team against team, like a trainer battle: when a Bugmon is knocked out the next one comes in.

    The survivor keeps its remaining HP. Whoever still has a Bugmon standing at the end wins.
    """
    def lineup(team: list[dict], side: str) -> list[tuple[dict, engine.Combatant]]:
        return [(b, engine.Combatant.build(data.BUGDEX[b["species_id"]], level_of(b), name=f"{side}{i}", power=b.get("power", 1)))
                for i, b in enumerate(team)]

    a_side, b_side = lineup(mine, "A"), lineup(theirs, "B")
    names = {c.name: b.get("nickname") or data.BUGDEX[b["species_id"]].name for b, c in a_side + b_side}
    ia = ib = turns = 0
    log: list[dict] = []
    rounds: list[dict] = []
    fought_a, fought_b = set(), set()
    while ia < len(a_side) and ib < len(b_side):
        (bug_a, a), (bug_b, b) = a_side[ia], b_side[ib]
        fought_a.add(ia)
        fought_b.add(ib)
        start_a, start_b = a.hp, b.hp
        result = engine.simulate(a, b, f"{seed}:{ia}:{ib}")
        turns += result.turns
        for hit in result.log:
            h = asdict(hit)
            h["attacker"], h["defender"] = names.get(h["attacker"], h["attacker"]), names.get(h["defender"], h["defender"])
            log.append(h)
        rounds.append({"challenger": names[a.name], "opponent": names[b.name],
                       "winner": names[result.winner], "turns": result.turns,
                       "challenger_color": a.species.color, "opponent_color": b.species.color})
        if result.winner == a.name:
            b.hp = 0
            ib += 1
        else:
            a.hp = 0
            ia += 1
        # For the replay: the winner stays in with the HP it has left.
        rounds[-1].update({"challenger_hp": [start_a, max(0, a.hp), a.max_hp], "opponent_hp": [start_b, max(0, b.hp), b.max_hp]})
    won = ia < len(a_side)
    survivors = [a_side[i][0] for i in fought_a if a_side[i][1].hp > 0] if won else \
                [b_side[i][0] for i in fought_b if b_side[i][1].hp > 0]
    return {"won": won, "turns": turns, "log": log, "rounds": rounds, "survivors": survivors,
            "knocked_out": {"challenger": ia, "opponent": ib}}


@router.post("/challenges", status_code=status.HTTP_201_CREATED,
             summary="Sfida un allenatore: la tua squadra contro la sua. Per vincere devi mettere KO tutti i suoi Bugmon")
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
    their_team = sorted(db.bugmons.find(in_team(opponent["_id"])), key=level_of, reverse=True)
    if not their_team:
        raise GameError(409, "NO_BUGMON", "L'avversario non ha Bugmon.")
    # Your chosen Bugmon starts, then the rest of your team; they start with their strongest.
    my_team = [mine] + [b for b in db.bugmons.find(in_team(trainer["_id"]), sort=[("caught_at", 1)]) if b["_id"] != mine["_id"]]
    theirs = their_team[0]

    seed = f"{mine['_id']}:{theirs['_id']}:{now().timestamp()}"
    fight = _team_fight(my_team, their_team, seed)
    won, turns, log = fight["won"], fight["turns"], fight["log"]
    winner, loser = (trainer, opponent) if won else (opponent, trainer)
    add_team_xp(winner, data.XP_PER_WIN)
    add_team_xp(loser, data.XP_PER_LOSS)
    add_points(winner["_id"], data.POINTS_WIN, wins=1)
    add_points(loser["_id"], losses=1)
    c = {"kind": "pvp", "challenger_id": trainer["_id"], "opponent_id": opponent["_id"],
         "challenger": _side(mine, trainer["name"]), "opponent": _side(theirs, opponent["name"]),
         "winner_id": winner["_id"], "winner_name": winner["name"], "loser_name": loser["name"],
         "turns": turns, "log": log, "rounds": fight["rounds"],
         "team_size": {"challenger": len(my_team), "opponent": len(their_team)},
         "knocked_out": fight["knocked_out"], "opponent_preset": bool(opponent.get("npc") or opponent.get("system")),
         "created_at": now()}
    c["_id"] = db.challenges.insert_one(c)
    return challenge_out(c)


@router.get("/challenges", summary="Lo storico delle tue sfide (fatte e ricevute)")
def list_challenges(trainer: dict = Depends(current_trainer)) -> list[dict]:
    rows = get_db().challenges.find({"$or": [{"challenger_id": trainer["_id"]}, {"opponent_id": trainer["_id"]}]},
                                    sort=[("created_at", -1)], limit=30)
    return [challenge_out(c) for c in rows]


@router.get("/challenges/summary", summary="Per ogni avversario: sfide, vittorie, sconfitte e ultima sfida (su tutto lo storico)")
def challenges_summary(trainer: dict = Depends(current_trainer)) -> list[dict]:
    rows = get_db().challenges.find({"$or": [{"challenger_id": trainer["_id"]}, {"opponent_id": trainer["_id"]}]},
                                    sort=[("created_at", -1)], projection={"log": 0, "rounds": 0})
    rivals: dict[str, dict] = {}
    for c in rows:
        mine_first = c["challenger_id"] == trainer["_id"]
        rival = c["opponent"]["trainer"] if mine_first else c["challenger"]["trainer"]
        entry = rivals.setdefault(rival, {"rival": rival, "challenges": 0, "won": 0, "lost": 0, "last": {
            "id": sid(c["_id"]), "challenger": c["challenger"]["trainer"], "opponent": c["opponent"]["trainer"],
            "winner_name": c["winner_name"], "turns": c["turns"], "created_at": c["created_at"]}})
        entry["challenges"] += 1
        entry["won" if c["winner_id"] == trainer["_id"] else "lost"] += 1
    return list(rivals.values())


def _mission(mission_id: str) -> dict:
    m = MISSIONS.get(mission_id)
    if m is None:
        raise GameError(404, "MISSION_NOT_FOUND", "Missione non trovata.")
    return m


@router.get("/missions", tags=["missions"], summary="Le missioni contro gli avversari speciali")
def list_missions(trainer: dict = Depends(current_trainer)) -> list[dict]:
    done = set(trainer.get("missions_done", []))
    return [{**{k: v for k, v in m.items() if k not in ("species_id", "first_level")},
             "bugmon": {"species": species_ref(data.BUGDEX[m["species_id"]]), "level": m["level"]},
             "completed": m["id"] in done} for m in MISSIONS.values()]


@router.post("/missions/{mission_id}/fight", tags=["missions"], summary="Combatti contro l'avversario della missione")
def fight_mission(mission_id: str, body: MissionFightIn, trainer: dict = Depends(current_trainer)) -> dict:
    m = _mission(mission_id)
    mine = own_bugmon(trainer, body.bugmon_id)
    first = mission_id not in trainer.get("missions_done", [])
    debut = mission_id not in trainer.get("missions_tried", [])
    # Frank's first match is a set-up: he brings his best Deadlock and always wins.
    # Always stronger than you, whatever your level (so even a Lv. 100 team loses the first time).
    level = max(m["first_level"], level_of(mine) + 20) if debut else m["level"]  # he cheats: may go past Lv. 100
    won, turns, log = _fight(mine, data.BUGDEX[m["species_id"]], level, f"{mission_id}:{mine['_id']}:{now().timestamp()}")
    if debut:
        for _ in range(20):
            if not won:
                break
            won, turns, log = _fight(mine, data.BUGDEX[m["species_id"]], level, f"{mission_id}:{mine['_id']}:{now().timestamp()}:{_}")
        get_db().trainers.update_one({"_id": trainer["_id"]}, {"$addToSet": {"missions_tried": mission_id}})
    db = get_db()
    if not first:
        # Already completed: you can play again for fun, but no XP, points or wins (no farming on an easy Frank).
        return {"mission": m["id"], "won": won, "turns": turns, "log": log, "rematch": False, "xp_gained": 0,
                "message": (f"Hai battuto di nuovo {m['name']}, ma la missione è già completata: niente XP né punti."
                            if won else f"{m['name']} ti ha battuto. La missione è già completata: niente XP né punti.")}
    add_team_xp(trainer, data.XP_PER_WIN if won else data.XP_PER_LOSS)
    if won:
        add_points(trainer["_id"], m["reward_points"], wins=1)
        db.trainers.update_one({"_id": trainer["_id"]}, {"$addToSet": {"missions_done": mission_id}})
    else:
        add_points(trainer["_id"], losses=1)
    return {"mission": m["id"], "won": won, "turns": turns, "log": log, "rematch": not won,
            "xp_gained": data.XP_PER_WIN if won else data.XP_PER_LOSS,
            "message": (f"Hai battuto {m['name']}! +{data.XP_PER_WIN} XP a tutto il team." if won else
                        f"{m['name']} ti ha battuto. Il team prende comunque +{data.XP_PER_LOSS} XP. Prenditi la rivincita!")}


@router.post("/missions/{mission_id}/flee", tags=["missions"], summary="Scappa dalla missione")
def flee_mission(mission_id: str, _: dict = Depends(current_trainer)) -> dict:
    m = _mission(mission_id)
    return {"mission": m["id"], "message": f"Sei scappato da {m['name']}. Potrai riprovare quando vuoi."}
