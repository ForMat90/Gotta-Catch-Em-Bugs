from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Battle, Challenge, Encounter, LegendaryClaim, OwnedBugmon, Trainer
from ..security import admin_trainer

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_trainer)])


@router.post("/reset", summary="Cancella tutti gli allenatori (tranne gli admin) e libera Heisenbug")
def reset(db: Session = Depends(get_db)) -> dict:
    for model in (Challenge, Battle, Encounter, LegendaryClaim):
        db.execute(delete(model))
    admin_ids = select(Trainer.id).where(Trainer.role == "admin")
    db.execute(delete(OwnedBugmon).where(OwnedBugmon.trainer_id.not_in(admin_ids)))
    removed = db.execute(delete(Trainer).where(Trainer.role != "admin")).rowcount
    db.commit()
    return {"status": "reset", "trainers_removed": removed}


@router.get("/stats", summary="Numeri del server")
def stats(db: Session = Depends(get_db)) -> dict:
    def count(model) -> int:
        return db.scalar(select(func.count()).select_from(model)) or 0
    return {
        "trainers": count(Trainer), "bugmons": count(OwnedBugmon), "encounters": count(Encounter),
        "battles": count(Battle), "challenges": count(Challenge),
    }
