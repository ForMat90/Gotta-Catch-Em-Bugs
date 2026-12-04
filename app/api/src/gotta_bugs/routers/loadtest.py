from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..db import get_db
from ..game import data
from ..security import create_token, current_trainer, hash_password
from ..services import add_bugmon, now

router = APIRouter(prefix="/loadtest", tags=["load testing"])

LOADTEST_PASSWORD = "loadtest-pass-2026"


class TrainersIn(BaseModel):
    count: int = Field(default=50, ge=1, le=200)
    prefix: str = Field(default="lt", pattern=r"^[a-z0-9-]{1,12}$")


@router.post("/trainers", summary="Crea in un colpo N allenatori di prova e restituisce i loro token")
def create_trainers(body: TrainersIn, _: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    password_hash = hash_password(LOADTEST_PASSWORD)
    run = secrets.token_hex(3)
    created = []
    for i in range(body.count):
        doc = {"email": f"{body.prefix}-{run}-{i}@loadtest.local", "password_hash": password_hash,
               "name": f"{body.prefix}-{run}-{i}"[:20], "squad": "loadtest", "role": "trainer", "points": 0,
               "wins": 0, "losses": 0, "bugmon_ids": [], "created_at": now()}
        doc["_id"] = db.trainers.insert_one(doc)
        add_bugmon(doc["_id"], data.STARTERS["null-pointer"], data.STARTER_LEVEL)
        token, _ = create_token(doc)
        created.append({"id": str(doc["_id"]), "email": doc["email"], "password": LOADTEST_PASSWORD, "token": token})
    return {"count": len(created), "trainers": created}


@router.post("/cleanup", summary="Cancella gli allenatori di prova (squadra loadtest o email @loadtest.local) e i loro dati")
def cleanup(_: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    ids = [t["_id"] for t in db.trainers.find({}, projection={"_id": 1, "squad": 1, "email": 1})
           if t.get("squad") == "loadtest" or str(t.get("email", "")).endswith("@loadtest.local")]
    db.bugmons.delete_many({"owner_id": {"$in": ids}})
    for name in ("encounters", "battles"):
        getattr(db, name).delete_many({"trainer_id": {"$in": ids}})
    removed = db.trainers.delete_many({"_id": {"$in": ids}}).deleted_count
    return {"removed": removed}
