from __future__ import annotations

import threading
import time

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import bugs
from ..db import get_db
from ..errors import GameError
from ..models import OwnedBugmon, Trainer
from ..schemas import LeaderboardRow

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])

# Bookkeeping used only by the planted bugs.
_lock = threading.Lock()
_in_flight = 0
_served = 0
OVERLOAD_LIMIT = 12


def _enter() -> None:
    global _in_flight, _served
    with _lock:
        _served += 1
        _in_flight += 1
        busy = _in_flight
    if bugs.is_on("leaderboard-overload") and busy > OVERLOAD_LIMIT:
        _leave()
        raise GameError(500, "INTERNAL_ERROR", "Database connection pool exhausted")
    if bugs.is_on("leaderboard-slowdown"):
        # Every ranking ever served is "cached" and never evicted: each call gets a bit slower.
        time.sleep(min(3.0, _served * 0.001))
    if bugs.is_on("leaderboard-overload"):
        time.sleep(0.05)


def _leave() -> None:
    global _in_flight
    with _lock:
        _in_flight -= 1


@router.get("", response_model=list[LeaderboardRow],
            summary="Classifica: punti, poi vittorie, poi username in ordine alfabetico")
def leaderboard(limit: int = Query(default=10, ge=1, le=50), db: Session = Depends(get_db)) -> list[LeaderboardRow]:
    _enter()
    try:
        caught = (select(OwnedBugmon.trainer_id, func.count().label("caught"))
                  .group_by(OwnedBugmon.trainer_id).subquery())
        rows = db.execute(
            select(Trainer.username, Trainer.points, Trainer.wins, func.coalesce(caught.c.caught, 0))
            .outerjoin(caught, caught.c.trainer_id == Trainer.id)
            .where(Trainer.role != "admin")
            .order_by(Trainer.points.desc(), Trainer.wins.desc(), Trainer.username.asc())
            .limit(limit)
        ).all()
        return [LeaderboardRow(rank=i, username=u, points=p, wins=w, caught=c)
                for i, (u, p, w, c) in enumerate(rows, 1)]
    finally:
        _leave()
