from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import GameError
from ..models import OwnedBugmon, Trainer
from ..schemas import BugmonOut, NicknameIn, bugmon_out
from ..security import current_trainer
from .deps import own_bugmon, team_size

router = APIRouter(prefix="/team", tags=["team"])


@router.get("", response_model=list[BugmonOut], summary="Il tuo team (massimo 6)")
def get_team(trainer: Trainer = Depends(current_trainer), db: Session = Depends(get_db)) -> list[BugmonOut]:
    rows = db.scalars(select(OwnedBugmon).where(OwnedBugmon.trainer_id == trainer.id).order_by(OwnedBugmon.id))
    return [bugmon_out(b) for b in rows]


@router.get("/{bugmon_id}", response_model=BugmonOut, summary="Un Bugmon del tuo team")
def get_bugmon(bugmon_id: int, trainer: Trainer = Depends(current_trainer),
               db: Session = Depends(get_db)) -> BugmonOut:
    return bugmon_out(own_bugmon(db, trainer, bugmon_id))


@router.patch("/{bugmon_id}", response_model=BugmonOut, summary="Dai (o togli) un soprannome")
def rename(bugmon_id: int, body: NicknameIn, trainer: Trainer = Depends(current_trainer),
           db: Session = Depends(get_db)) -> BugmonOut:
    bugmon = own_bugmon(db, trainer, bugmon_id)
    bugmon.nickname = body.nickname.strip() if body.nickname and body.nickname.strip() else None
    db.commit()
    return bugmon_out(bugmon)


@router.delete("/{bugmon_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Libera un Bugmon")
def release(bugmon_id: int, trainer: Trainer = Depends(current_trainer), db: Session = Depends(get_db)) -> None:
    bugmon = own_bugmon(db, trainer, bugmon_id)
    if team_size(db, trainer) <= 1:
        raise GameError(409, "LAST_BUGMON", "Non puoi liberare il tuo ultimo Bugmon.")
    db.delete(bugmon)
    db.commit()
