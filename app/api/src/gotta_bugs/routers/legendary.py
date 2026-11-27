from __future__ import annotations

import time

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import bugs
from ..db import get_db
from ..errors import GameError
from ..game import data
from ..models import LegendaryClaim, OwnedBugmon, Trainer
from ..schemas import BugmonOut, LegendaryOut, bugmon_out, species_ref
from ..security import current_trainer
from .deps import ensure_team_has_room

router = APIRouter(prefix="/legendary", tags=["legendary"])

LEGENDARY_LEVEL = 40


def _owner(db: Session) -> str | None:
    if bugs.is_on("legendary-race"):
        row = db.scalar(select(OwnedBugmon).where(OwnedBugmon.species_id == data.LEGENDARY_SPECIES_ID)
                        .order_by(OwnedBugmon.id))
        return row.trainer.username if row else None
    claim = db.get(LegendaryClaim, data.LEGENDARY_SPECIES_ID)
    return db.get(Trainer, claim.trainer_id).username if claim else None


@router.get("", response_model=LegendaryOut, summary="Lo stato del leggendario Heisenbug")
def get_legendary(db: Session = Depends(get_db)) -> LegendaryOut:
    owner = _owner(db)
    return LegendaryOut(species=species_ref(data.BUGDEX[data.LEGENDARY_SPECIES_ID]),
                        available=owner is None, owner=owner)


@router.post("/catch", status_code=status.HTTP_201_CREATED, response_model=BugmonOut,
             summary="Cattura Heisenbug. Ne esiste uno solo: vince il primo che arriva.")
def catch_legendary(trainer: Trainer = Depends(current_trainer), db: Session = Depends(get_db)) -> BugmonOut:
    ensure_team_has_room(db, trainer)
    species_id = data.LEGENDARY_SPECIES_ID

    if bugs.is_on("legendary-race"):
        already = db.scalar(select(OwnedBugmon).where(OwnedBugmon.species_id == species_id))
        if already is not None:
            raise GameError(409, "ALREADY_CLAIMED", "Heisenbug è già stato catturato.")
        time.sleep(0.25)  # "checking the quantum state..."
    else:
        db.add(LegendaryClaim(species_id=species_id, trainer_id=trainer.id))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise GameError(409, "ALREADY_CLAIMED", "Heisenbug è già stato catturato.")

    bugmon = OwnedBugmon(trainer_id=trainer.id, species_id=species_id, base_level=LEGENDARY_LEVEL)
    db.add(bugmon)
    trainer.points += data.POINTS_LEGENDARY
    db.commit()
    return bugmon_out(bugmon)
