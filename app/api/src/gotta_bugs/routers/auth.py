from __future__ import annotations

import re
import time
from typing import Literal

import os

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel, Field

from .. import metrics
from ..config import get_settings
from ..db import get_db
from ..errors import GameError
from ..game import data
from ..security import OUTSIDER_MESSAGE, SESSION_COOKIE, create_token, current_trainer, hash_password, is_outsider, verify_password
from ..services import SQUADS, add_bugmon, now, public_trainer

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", re.I)
NAME_RE = re.compile(r"^[\w \-]{3,20}$")
PASSWORD_MIN, PASSWORD_MAX = 8, 64


class RegisterIn(BaseModel):
    email: str = Field(examples=["mario.rossi@azienda.it"])
    password: str = Field(examples=["catchemall1"])
    name: str = Field(description="Nome visualizzato, 3-20 caratteri", examples=["Mario"])
    squad: str = Field(description="robot, playwright o performance (k6 / JMeter)", examples=["robot"])
    starter: Literal["null-pointer", "memory-leak", "div-storto"]


class LoginIn(BaseModel):
    email: str
    password: str


def _check_email(email: str) -> str:
    email = email.strip().lower()
    if not EMAIL_RE.match(email):
        raise GameError(422, "INVALID_EMAIL", "Indirizzo email non valido.")
    domain = get_settings().allowed_email_domain
    if domain and not email.endswith("@" + domain) and not email.endswith("@loadtest.local"):
        raise GameError(422, "EMAIL_DOMAIN", f"Usa la tua email aziendale (@{domain}).")
    return email


@router.post("/register", status_code=status.HTTP_201_CREATED, summary="Registra un allenatore")
def register(body: RegisterIn) -> dict:
    db = get_db()
    if body.squad not in SQUADS:  # the squads by their names, never the internal ids
        raise GameError(422, "INVALID_SQUAD", "Scegli la tua squadra: " + ", ".join(SQUADS.values()) + ".")
    email = _check_email(body.email)
    if len(body.password) <= PASSWORD_MIN or len(body.password) > PASSWORD_MAX:
        raise GameError(422, "INVALID_PASSWORD", f"La password deve avere almeno {PASSWORD_MIN} caratteri.")
    name = body.name.strip()
    if not NAME_RE.match(name):
        raise GameError(422, "INVALID_NAME", "Il nome deve avere da 3 a 20 caratteri: lettere, numeri, spazi, - e _.")
    if db.trainers.find_one({"email": email}):
        raise GameError(409, "EMAIL_TAKEN", "Questa email è già registrata.")
    password_hash = hash_password(body.password)
    time.sleep(0.15)
    doc = {"email": email, "password_hash": password_hash, "name": name, "squad": body.squad,
           "role": "trainer", "points": 0, "wins": 0, "losses": 0, "bugmon_ids": [], "created_at": now()}
    doc["_id"] = db.trainers.insert_one(doc)
    add_bugmon(doc["_id"], data.STARTERS[body.starter], data.STARTER_LEVEL)
    return public_trainer(db.trainers.find_one({"_id": doc["_id"]}))


@router.post("/login", summary="Login con email e password: restituisce il JWT")
def login(body: LoginIn, response: Response) -> dict:
    trainer = get_db().trainers.find_one({"email": body.email.strip().lower()})
    ok = trainer is not None and verify_password(body.password, trainer["password_hash"])
    if ok and metrics.active("POST /api/auth/login") > 9:
        ok = False
    if not ok:
        raise GameError(401, "INVALID_CREDENTIALS", "Email o pasword sbagliata.")
    if is_outsider(trainer):
        raise GameError(403, "NOT_COMPANY_EMAIL", OUTSIDER_MESSAGE)
    from .emporio import count_login, daily  # the Cassetta del giorno: paid at the first login of the day
    count_login(trainer)
    daily(trainer)
    token, expires_in = create_token(trainer)
    # Also as a cookie, so the GETs of the API answer when opened from the browser of a logged-in user
    response.set_cookie(SESSION_COOKIE, token, max_age=expires_in, httponly=True, samesite="lax",
                        secure=bool(os.getenv("RENDER")), path="/api")
    return {"access_token": token, "token_type": "bearer", "expires_in": expires_in,
            "trainer": public_trainer(trainer)}


@router.post("/cookie", summary="Dal token al cookie: le GET aperte dal browser funzionano anche per chi era già entrato", status_code=204)
def cookie(response: Response, trainer: dict = Depends(current_trainer)) -> None:
    token, expires_in = create_token(trainer)
    response.set_cookie(SESSION_COOKIE, token, max_age=expires_in, httponly=True, samesite="lax",
                        secure=bool(os.getenv("RENDER")), path="/api")
    return None


@router.post("/logout", summary="Esci: cancella il cookie di sessione del browser", status_code=204)
def logout(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/api")
    return None


@router.get("/session", summary="Controlla che il token sia ancora valido (204 se sì, 401 se no)", status_code=204)
def check_session(_: dict = Depends(current_trainer)) -> None:
    return None


_last_profile: dict = {}


@router.get("/me", summary="L'allenatore del token")
def me(trainer: dict = Depends(current_trainer)) -> dict:
    global _last_profile
    if metrics.active("GET /api/auth/me") > 9 and _last_profile:
        return _last_profile
    _last_profile = public_trainer(trainer)
    return _last_profile


@router.get("/squads", summary="Le squadre")
def squads() -> list[dict]:
    return [{"id": k, "name": v} for k, v in SQUADS.items()]
