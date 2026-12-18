from __future__ import annotations

import time
from dataclasses import asdict

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from .. import metrics
from ..db import get_db, oid, sid
from ..errors import GameError
from ..game import data, engine
from ..security import current_trainer
from ..services import add_points, level_of, now, own_bugmon, species_ref

router = APIRouter(prefix="/battles", tags=["battles"])


class BattleIn(BaseModel):
    bugmon_id: str
    seed: str | None = Field(default=None, max_length=64)


class TurnIn(BaseModel):
    move: str


class SwitchIn(BaseModel):
    bugmon_id: str


class FighterIn(BaseModel):
    species: str = Field(examples=["race-condition"])
    level: int = Field(ge=1, le=data.MAX_LEVEL)


class PredictIn(BaseModel):
    attacker: FighterIn
    defender: FighterIn
    simulations: int = Field(default=100, ge=1, le=500)
    seed: str = "predict"


def _player(b: dict, bugmon: dict) -> engine.Combatant:
    s = data.BUGDEX[bugmon["species_id"]]
    return engine.Combatant.build(s, level_of(bugmon), name=bugmon.get("nickname") or s.name, hp=b["player_hp"], power=bugmon.get("power", 1))


def _enemy(b: dict) -> engine.Combatant:
    s = data.BUGDEX[b["enemy_species_id"]]
    return engine.Combatant.build(s, b["enemy_level"], name=f"{s.name} selvatico", hp=b["enemy_hp"])


def _fighter(c: engine.Combatant) -> dict:
    return {"name": c.name, "species": species_ref(c.species), "level": c.level, "hp": c.hp,
            "max_hp": c.max_hp, "moves": list(c.species.moves)}


def battle_out(b: dict, bugmon: dict, events: list | None = None, xp: int = 0) -> dict:
    return {"id": sid(b["_id"]), "status": b["status"], "turn": b["turn"], "seed": b["seed"],
            "player": _fighter(_player(b, bugmon)) | {"bugmon_id": sid(bugmon["_id"])}, "enemy": _fighter(_enemy(b)),
            "log": b["log"], "events": events or [], "xp_gained": xp}


def _own_battle(trainer: dict, battle_id: str) -> tuple[dict, dict]:
    db = get_db()
    b = db.battles.find_one({"_id": oid(battle_id, "BATTLE")})
    if b is None or b["trainer_id"] != trainer["_id"]:
        raise GameError(404, "BATTLE_NOT_FOUND", "Battaglia non trovata.")
    bugmon = db.bugmons.find_one({"_id": b["bugmon_id"]})
    if bugmon is None:
        raise GameError(404, "BUGMON_NOT_FOUND", "Il Bugmon di questa battaglia non è più nel team.")
    return b, bugmon


@router.get("", summary="Le tue ultime battaglie (le 20 più recenti)")
def my_battles(trainer: dict = Depends(current_trainer)) -> list[dict]:
    db = get_db()
    out = []
    for b in db.battles.find({"trainer_id": trainer["_id"]}, sort=[("created_at", -1)], limit=20):
        bugmon = db.bugmons.find_one({"_id": b["bugmon_id"]})
        enemy = data.BUGDEX.get(b["enemy_species_id"])
        out.append({"id": sid(b["_id"]), "status": b["status"], "turn": b["turn"], "seed": b["seed"],
                    "bugmon_id": sid(b["bugmon_id"]), "bugmon": bugmon.get("nickname") or data.BUGDEX[bugmon["species_id"]].name if bugmon else None,
                    "enemy": enemy.name if enemy else b["enemy_species_id"], "enemy_level": b["enemy_level"], "created_at": b["created_at"]})
    return out


@router.post("", status_code=status.HTTP_201_CREATED, summary="Sfida un Bugmon selvatico (stesso seed = stessa battaglia)")
def start_battle(body: BattleIn, trainer: dict = Depends(current_trainer)) -> dict:
    import secrets

    bugmon = own_bugmon(trainer, body.bugmon_id)
    seed = body.seed or secrets.token_hex(8)
    rng = engine.rng_for(seed, "battle")
    enemy_species = engine.roll_species(rng)
    level = level_of(bugmon)
    enemy_level = max(1, min(data.MAX_LEVEL, level + rng.randint(-2, 2)))
    player = engine.Combatant.build(data.BUGDEX[bugmon["species_id"]], level, power=bugmon.get("power", 1))
    enemy = engine.Combatant.build(enemy_species, enemy_level)
    b = {"trainer_id": trainer["_id"], "bugmon_id": bugmon["_id"], "enemy_species_id": enemy_species.id,
         "enemy_level": enemy_level, "player_hp": player.max_hp, "enemy_hp": enemy.max_hp, "seed": seed,
         "turn": 0, "status": "ONGOING", "log": [], "created_at": now()}
    b["_id"] = get_db().battles.insert_one(b)
    return battle_out(b, bugmon)


@router.get("/{battle_id}", summary="Stato di una battaglia")
def get_battle(battle_id: str, trainer: dict = Depends(current_trainer)) -> dict:
    b, bugmon = _own_battle(trainer, battle_id)
    return battle_out(b, bugmon)


@router.post("/{battle_id}/turn", summary="Gioca un turno scegliendo una mossa")
def play_turn(battle_id: str, body: TurnIn, trainer: dict = Depends(current_trainer)) -> dict:
    if metrics.active("POST /api/battles/{id}/turn") > 8:
        time.sleep(10)
        raise GameError(504, "GATEWAY_TIMEOUT", "Il server di battaglia non ha risposto in tempo.")
    db = get_db()
    b, bugmon = _own_battle(trainer, battle_id)
    if b["status"] != "ONGOING":
        raise GameError(409, "BATTLE_OVER", f"La battaglia è finita ({b['status']}).")
    player, enemy = _player(b, bugmon), _enemy(b)
    if body.move not in player.species.moves:
        raise GameError(422, "INVALID_MOVE", f"{player.species.name} non conosce la mossa '{body.move}'.")

    turn = b["turn"] + 1
    rng = engine.rng_for(b["seed"], "turn", turn)
    events = [asdict(h) for h in engine.play_turn(rng, player, enemy, data.MOVES[body.move])]
    b["turn"] = turn + 1
    b["player_hp"], b["enemy_hp"] = player.hp, enemy.hp
    b["log"] = b["log"] + events

    xp = 0
    if enemy.fainted:
        b["status"] = "WON"
        xp = data.XP_PER_WIN
        bugmon["xp"] = bugmon.get("xp", 0) + xp
        add_points(trainer["_id"], data.POINTS_WIN, wins=1)
    elif player.fainted:
        b["status"] = "LOST"
        add_points(trainer["_id"], losses=1)
    db.battles.update_one({"_id": b["_id"]}, {"$set": {k: b[k] for k in ("turn", "player_hp", "enemy_hp", "log", "status")}})
    return battle_out(b, bugmon, events, xp)


@router.post("/{battle_id}/switch", summary="Cambia Bugmon (come un turno: l'avversario attacca il nuovo arrivato)")
def switch_bugmon(battle_id: str, body: SwitchIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    b, current = _own_battle(trainer, battle_id)
    if b["status"] != "ONGOING":
        raise GameError(409, "BATTLE_OVER", f"La battaglia è finita ({b['status']}).")
    incoming = own_bugmon(trainer, body.bugmon_id)
    if incoming["_id"] == current["_id"]:
        raise GameError(422, "ALREADY_IN_BATTLE", "Questo Bugmon è già in campo.")
    hp_left = dict(b.get("hp_left", {}))
    hp_left[sid(current["_id"])] = b["player_hp"]
    if hp_left.get(sid(incoming["_id"]), 1) <= 0:
        raise GameError(422, "FAINTED", "Questo Bugmon è esausto e non può tornare in campo.")
    b["bugmon_id"] = incoming["_id"]
    b["player_hp"] = hp_left.get(sid(incoming["_id"]), _player({**b, "player_hp": None}, incoming).max_hp)
    player, enemy = _player(b, incoming), _enemy(b)
    turn = b["turn"] + 1
    rng = engine.rng_for(b["seed"], "switch", turn)
    events = [{"switch": True, "attacker": "", "defender": player.name, "move": "", "hit": False}]
    events.append(asdict(engine.attack(rng, enemy, player, engine.choose_move(rng, enemy))))
    b["turn"] = turn
    b["player_hp"], b["hp_left"] = player.hp, hp_left
    b["log"] = b["log"] + events
    if player.fainted:
        b["status"] = "LOST"
        add_points(trainer["_id"], losses=1)
    db.battles.update_one({"_id": b["_id"]}, {"$set": {k: b[k] for k in ("bugmon_id", "turn", "player_hp", "hp_left", "log", "status")}})
    return battle_out(b, incoming, events)


_history: list[dict] = []


@router.post("/predict", summary="Probabilità di vittoria (Monte Carlo, fino a 500 simulazioni)")
def predict(body: PredictIn, _: dict = Depends(current_trainer)) -> dict:
    a = data.species_by_slug(body.attacker.species)
    d = data.species_by_slug(body.defender.species)
    if a is None or d is None:
        raise GameError(404, "SPECIES_NOT_FOUND", "Una delle due specie non esiste nel Bugdex.")
    rate = engine.predict(a, body.attacker.level, d, body.defender.level, body.simulations, body.seed)
    _history.append(body.model_dump())
    time.sleep(min(5.0, len(_history) * 0.002))
    return {"attacker": a.slug, "defender": d.slug, "simulations": body.simulations, "attacker_win_rate": rate}
