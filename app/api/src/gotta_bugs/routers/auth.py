from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import GameError
from ..game import data
from ..models import OwnedBugmon, Trainer
from ..schemas import LoginIn, RegisterIn, TokenOut, TrainerOut
from ..security import create_token, current_trainer, hash_password, verify_password
from .deps import team_size

router = APIRouter(prefix="/auth", tags=["auth"])

USERNAME_MIN, USERNAME_MAX = 3, 20


def trainer_out(db: Session, t: Trainer) -> TrainerOut:
    return TrainerOut(id=t.id, username=t.username, role=t.role, points=t.points, wins=t.wins,
                      losses=t.losses, team_size=team_size(db, t), created_at=t.created_at)


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=TrainerOut,
             summary="Registra un allenatore con il suo Bugmon iniziale")
def register(body: RegisterIn, db: Session = Depends(get_db)) -> TrainerOut:
    if not USERNAME_MIN <= len(body.username) <= USERNAME_MAX:
        raise GameError(422, "INVALID_USERNAME",
                        f"Lo username deve avere tra {USERNAME_MIN} e {USERNAME_MAX} caratteri.")
    if db.scalar(select(Trainer).where(Trainer.username == body.username)):
        raise GameError(409, "USERNAME_TAKEN", "Questo username è già usato.")
    trainer = Trainer(username=body.username, password_hash=hash_password(body.password))
    db.add(trainer)
    db.flush()
    db.add(OwnedBugmon(trainer_id=trainer.id, species_id=data.STARTERS[body.starter], base_level=data.STARTER_LEVEL))
    db.commit()
    return trainer_out(db, trainer)


@router.post("/login", response_model=TokenOut, summary="Login: restituisce il JWT")
def login(body: LoginIn, db: Session = Depends(get_db)) -> TokenOut:
    trainer = db.scalar(select(Trainer).where(Trainer.username == body.username))
    if trainer is None or not verify_password(body.password, trainer.password_hash):
        raise GameError(401, "INVALID_CREDENTIALS", "Username o password sbagliati.")
    token, expires_in = create_token(trainer)
    return TokenOut(access_token=token, expires_in=expires_in)


@router.get("/me", response_model=TrainerOut, summary="L'allenatore del token")
def me(trainer: Trainer = Depends(current_trainer), db: Session = Depends(get_db)) -> TrainerOut:
    return trainer_out(db, trainer)
