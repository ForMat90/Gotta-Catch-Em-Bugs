from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import GameError
from ..game import data, engine
from ..models import Battle, OwnedBugmon, Trainer
from ..schemas import (BattleIn, BattleOut, Fighter, HitOut, PredictIn, PredictOut, TurnIn,
                       bugmon_level, species_ref)
from ..security import current_trainer
from .deps import new_seed, own_bugmon, type_chart

router = APIRouter(prefix="/battles", tags=["battles"])


def _player(b: Battle, bugmon: OwnedBugmon) -> engine.Combatant:
    s = data.BUGDEX[bugmon.species_id]
    return engine.Combatant.build(s, bugmon_level(bugmon), name=bugmon.nickname or s.name, hp=b.player_hp)


def _enemy(b: Battle) -> engine.Combatant:
    s = data.BUGDEX[b.enemy_species_id]
    return engine.Combatant.build(s, b.enemy_level, name=f"{s.name} selvatico", hp=b.enemy_hp)


def _fighter(c: engine.Combatant) -> Fighter:
    return Fighter(name=c.name, species=species_ref(c.species), level=c.level, hp=c.hp,
                   max_hp=c.max_hp, moves=list(c.species.moves))


def battle_out(b: Battle, bugmon: OwnedBugmon, events: list[dict] | None = None, xp: int = 0) -> BattleOut:
    return BattleOut(id=b.id, status=b.status, turn=b.turn, seed=b.seed,
                     player=_fighter(_player(b, bugmon)), enemy=_fighter(_enemy(b)),
                     log=[HitOut(**h) for h in b.log], events=[HitOut(**h) for h in events or []],
                     xp_gained=xp)


def _own_battle(db: Session, trainer: Trainer, battle_id: int) -> tuple[Battle, OwnedBugmon]:
    b = db.get(Battle, battle_id)
    if b is None or b.trainer_id != trainer.id:
        raise GameError(404, "BATTLE_NOT_FOUND", "Battaglia non trovata.")
    return b, db.get(OwnedBugmon, b.bugmon_id)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=BattleOut,
             summary="Sfida un Bugmon selvatico (stesso seed = stessa battaglia)")
def start_battle(body: BattleIn, trainer: Trainer = Depends(current_trainer),
                 db: Session = Depends(get_db)) -> BattleOut:
    bugmon = own_bugmon(db, trainer, body.bugmon_id)
    seed = new_seed(body.seed)
    rng = engine.rng_for(seed, "battle")
    enemy_species = engine.roll_species(rng)
    level = bugmon_level(bugmon)
    enemy_level = max(1, min(data.MAX_LEVEL, level + rng.randint(-2, 2)))
    player = engine.Combatant.build(data.BUGDEX[bugmon.species_id], level)
    enemy = engine.Combatant.build(enemy_species, enemy_level)
    b = Battle(trainer_id=trainer.id, bugmon_id=bugmon.id, enemy_species_id=enemy_species.id,
               enemy_level=enemy_level, player_hp=player.max_hp, enemy_hp=enemy.max_hp, seed=seed, log=[])
    db.add(b)
    db.commit()
    return battle_out(b, bugmon)


@router.get("/{battle_id}", response_model=BattleOut, summary="Stato di una battaglia")
def get_battle(battle_id: int, trainer: Trainer = Depends(current_trainer),
               db: Session = Depends(get_db)) -> BattleOut:
    b, bugmon = _own_battle(db, trainer, battle_id)
    return battle_out(b, bugmon)


@router.post("/{battle_id}/turn", response_model=BattleOut, summary="Gioca un turno scegliendo una mossa")
def play_turn(battle_id: int, body: TurnIn, trainer: Trainer = Depends(current_trainer),
              db: Session = Depends(get_db)) -> BattleOut:
    b, bugmon = _own_battle(db, trainer, battle_id)
    if b.status != "ONGOING":
        raise GameError(409, "BATTLE_OVER", f"La battaglia è finita ({b.status}).")
    player, enemy = _player(b, bugmon), _enemy(b)
    if body.move not in player.species.moves:
        raise GameError(422, "INVALID_MOVE", f"{player.species.name} non conosce la mossa '{body.move}'.")

    b.turn += 1
    rng = engine.rng_for(b.seed, "turn", b.turn)
    hits = engine.play_turn(rng, player, enemy, data.MOVES[body.move],
                            type_chart=type_chart())
    events = [asdict(h) for h in hits]
    b.player_hp, b.enemy_hp = player.hp, enemy.hp
    b.log = [*b.log, *events]

    xp = 0
    if enemy.fainted:
        b.status = "WON"
        xp = data.XP_PER_WIN
        bugmon.xp += xp
        trainer.wins += 1
        trainer.points += data.POINTS_WIN
    elif player.fainted:
        b.status = "LOST"
        trainer.losses += 1
    db.commit()
    return battle_out(b, bugmon, events, xp)


@router.post("/predict", response_model=PredictOut,
             summary="Probabilità di vittoria (Monte Carlo, fino a 500 simulazioni)")
def predict(body: PredictIn, _: Trainer = Depends(current_trainer)) -> PredictOut:
    a = data.species_by_slug(body.attacker.species)
    d = data.species_by_slug(body.defender.species)
    if a is None or d is None:
        raise GameError(404, "SPECIES_NOT_FOUND", "Una delle due specie non esiste nel Bugdex.")
    rate = engine.predict(a, body.attacker.level, d, body.defender.level, body.simulations, body.seed)
    return PredictOut(attacker=a.slug, defender=d.slug, simulations=body.simulations, attacker_win_rate=rate)
