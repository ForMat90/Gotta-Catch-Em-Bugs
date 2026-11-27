from __future__ import annotations

from dataclasses import asdict
from typing import Literal

from fastapi import APIRouter, Depends, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import GameError
from ..game import data, engine
from ..models import Challenge, OwnedBugmon, Trainer
from ..schemas import AcceptIn, ChallengeIn, ChallengeOut, HitOut, bugmon_level, bugmon_out
from ..security import current_trainer
from .deps import new_seed, own_bugmon, type_chart

router = APIRouter(prefix="/challenges", tags=["challenges"])


def challenge_out(db: Session, c: Challenge) -> ChallengeOut:
    challenger, opponent = db.get(Trainer, c.challenger_id), db.get(Trainer, c.opponent_id)
    winner = db.get(Trainer, c.winner_id) if c.winner_id else None
    opp_bugmon = db.get(OwnedBugmon, c.opponent_bugmon_id) if c.opponent_bugmon_id else None
    turns = max((h.get("turn", 0) for h in c.log), default=0)
    return ChallengeOut(
        id=c.id, challenger=challenger.username, opponent=opponent.username,
        challenger_bugmon=bugmon_out(db.get(OwnedBugmon, c.challenger_bugmon_id)),
        opponent_bugmon=bugmon_out(opp_bugmon) if opp_bugmon else None,
        status=c.status, winner=winner.username if winner else None, turns=turns,
        log=[HitOut(**{k: v for k, v in h.items() if k != "turn"}) for h in c.log], created_at=c.created_at,
    )


def _get(db: Session, challenge_id: int) -> Challenge:
    c = db.get(Challenge, challenge_id)
    if c is None:
        raise GameError(404, "CHALLENGE_NOT_FOUND", "Sfida non trovata.")
    return c


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ChallengeOut,
             summary="Sfida un altro allenatore")
def create_challenge(body: ChallengeIn, trainer: Trainer = Depends(current_trainer),
                     db: Session = Depends(get_db)) -> ChallengeOut:
    opponent = db.scalar(select(Trainer).where(Trainer.username == body.opponent))
    if opponent is None:
        raise GameError(404, "TRAINER_NOT_FOUND", f"Nessun allenatore '{body.opponent}'.")
    if opponent.id == trainer.id:
        raise GameError(422, "SELF_CHALLENGE", "Non puoi sfidare te stesso (anche se il codice lo fa spesso).")
    bugmon = own_bugmon(db, trainer, body.bugmon_id)
    c = Challenge(challenger_id=trainer.id, opponent_id=opponent.id, challenger_bugmon_id=bugmon.id,
                  seed=new_seed(None), log=[])
    db.add(c)
    db.commit()
    return challenge_out(db, c)


@router.get("", response_model=list[ChallengeOut], summary="Le sfide che ti riguardano")
def list_challenges(
    role: Literal["incoming", "outgoing", "all"] = "all",
    status_filter: Literal["PENDING", "DONE", "DECLINED"] | None = None,
    trainer: Trainer = Depends(current_trainer), db: Session = Depends(get_db),
) -> list[ChallengeOut]:
    query = select(Challenge)
    if role == "incoming":
        query = query.where(Challenge.opponent_id == trainer.id)
    elif role == "outgoing":
        query = query.where(Challenge.challenger_id == trainer.id)
    else:
        query = query.where(or_(Challenge.opponent_id == trainer.id, Challenge.challenger_id == trainer.id))
    if status_filter:
        query = query.where(Challenge.status == status_filter)
    return [challenge_out(db, c) for c in db.scalars(query.order_by(Challenge.id.desc()))]


@router.get("/{challenge_id}", response_model=ChallengeOut, summary="Una sfida")
def get_challenge(challenge_id: int, trainer: Trainer = Depends(current_trainer),
                  db: Session = Depends(get_db)) -> ChallengeOut:
    c = _get(db, challenge_id)
    if trainer.id not in (c.challenger_id, c.opponent_id):
        raise GameError(404, "CHALLENGE_NOT_FOUND", "Sfida non trovata.")
    return challenge_out(db, c)


@router.post("/{challenge_id}/accept", response_model=ChallengeOut,
             summary="Accetta la sfida: la battaglia viene simulata subito")
def accept(challenge_id: int, body: AcceptIn, trainer: Trainer = Depends(current_trainer),
           db: Session = Depends(get_db)) -> ChallengeOut:
    c = _get(db, challenge_id)
    if c.opponent_id != trainer.id:
        raise GameError(403, "NOT_YOUR_CHALLENGE", "Solo l'allenatore sfidato può accettare.")
    if c.status != "PENDING":
        raise GameError(409, "CHALLENGE_CLOSED", f"La sfida è già {c.status}.")
    mine = own_bugmon(db, trainer, body.bugmon_id)
    theirs = db.get(OwnedBugmon, c.challenger_bugmon_id)
    if theirs is None:
        raise GameError(409, "CHALLENGE_CLOSED", "Il Bugmon dello sfidante non esiste più.")

    a_species, b_species = data.BUGDEX[theirs.species_id], data.BUGDEX[mine.species_id]
    a = engine.Combatant.build(a_species, bugmon_level(theirs), name=f"challenger:{theirs.nickname or a_species.name}")
    b = engine.Combatant.build(b_species, bugmon_level(mine), name=f"opponent:{mine.nickname or b_species.name}")
    result = engine.simulate(a, b, c.seed, type_chart=type_chart())

    log, turn = [], 0
    for i, hit in enumerate(result.log):
        turn = i // 2 + 1
        log.append({**asdict(hit), "turn": turn})
    challenger_won = result.winner == a.name
    winner_trainer = db.get(Trainer, c.challenger_id) if challenger_won else trainer
    loser_trainer = trainer if challenger_won else db.get(Trainer, c.challenger_id)
    winner_bugmon = theirs if challenger_won else mine

    winner_trainer.wins += 1
    winner_trainer.points += data.POINTS_WIN
    loser_trainer.losses += 1
    winner_bugmon.xp += data.XP_PER_WIN
    c.opponent_bugmon_id, c.status, c.winner_id, c.log = mine.id, "DONE", winner_trainer.id, log
    db.commit()
    return challenge_out(db, c)


@router.post("/{challenge_id}/decline", response_model=ChallengeOut, summary="Rifiuta la sfida")
def decline(challenge_id: int, trainer: Trainer = Depends(current_trainer),
            db: Session = Depends(get_db)) -> ChallengeOut:
    c = _get(db, challenge_id)
    if c.opponent_id != trainer.id:
        raise GameError(403, "NOT_YOUR_CHALLENGE", "Solo l'allenatore sfidato può rifiutare.")
    if c.status != "PENDING":
        raise GameError(409, "CHALLENGE_CLOSED", f"La sfida è già {c.status}.")
    c.status = "DECLINED"
    db.commit()
    return challenge_out(db, c)
