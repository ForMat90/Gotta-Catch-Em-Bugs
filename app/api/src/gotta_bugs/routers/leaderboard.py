from __future__ import annotations

import threading
import time

from fastapi import APIRouter, Query

from .. import metrics
from ..db import get_db
from ..errors import GameError

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])

_lock = threading.Lock()
_cache: list[dict] = []
KEY = "GET /api/leaderboard"


@router.get("", summary="Classifica: punti, poi vittorie, poi nome")
def leaderboard(limit: int = Query(default=10, ge=1, le=50)) -> list[dict]:
    busy = metrics.active(KEY)
    if busy > 12:
        raise GameError(500, "INTERNAL_ERROR", "Database connection pool exhausted")
    with _lock:
        _cache.append({"limit": limit})
        delay = min(3.0, len(_cache) * 0.001)
    time.sleep(delay)
    rows = get_db().trainers.find({"role": "trainer", "system": {"$ne": True}}, sort=[("points", -1), ("wins", -1), ("name", 1)],
                                  limit=50 if busy > 6 else limit)
    return [{"rank": i, "id": str(t["_id"]), "name": t["name"], "squad": t.get("squad"), "points": t.get("points", 0),
             "wins": t.get("wins", 0), "caught": len(t.get("bugmon_ids", []))} for i, t in enumerate(rows, 1)]
