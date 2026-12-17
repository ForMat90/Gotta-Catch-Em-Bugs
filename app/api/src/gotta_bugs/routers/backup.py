"""Backups of the game data (admin only): one automatic copy a day (at 13:00, it replaces the previous one)
and at most 5 manual copies (the newest takes the place of the oldest). Download and restore.

Everything is in: players, Bugmon, reports with their screenshots, points, settings, matches, encounters.
A copy is saved in pieces (backup_chunks), because one MongoDB record holds at most 16 MB.
"""
from __future__ import annotations

import json
import threading
from datetime import datetime, time as dtime
from zoneinfo import ZoneInfo

from bson import json_util
from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response

from ..db import get_db, oid
from ..errors import GameError
from ..security import admin_trainer
from ..services import now

router = APIRouter(prefix="/admin/backups", tags=["admin"], dependencies=[Depends(admin_trainer)], include_in_schema=False)

SKIP = {"backups", "backup_chunks"}   # only the copies themselves stay out
CHUNK = 8_000_000                    # characters per piece, well under the 16 MB of a MongoDB record
MANUAL_KEEP = 5                 # manual copies: the newest takes the place of the oldest
AUTO_AT = dtime(13, 0)          # the automatic copy: every day at 13:00 (Rome), only one is kept
ROME = ZoneInfo("Europe/Rome")


def _collections(db) -> list[str]:
    return sorted(n for n in db._raw_db.list_collection_names() if n not in SKIP and not n.startswith("system."))


def _dump(db) -> dict:
    return {name: getattr(db, name).find({}) for name in _collections(db)}


def snapshot(reason: str, kind: str) -> dict:
    """Save a copy of the game data in the database. Automatic: only the newest stays. Manual: the newest 5 stay."""
    db = get_db()
    data = _dump(db)
    text = json_util.dumps(data)
    doc = {"at": now(), "kind": kind, "reason": reason, "counts": {k: len(v) for k, v in data.items()}, "size": len(text), "chunked": True}
    try:
        doc["_id"] = db.backups.insert_one(doc)
        for n, start in enumerate(range(0, len(text), CHUNK)):
            db.backup_chunks.insert_one({"backup_id": doc["_id"], "n": n, "text": text[start:start + CHUNK]})
    except Exception as err:  # noqa: BLE001 - e.g. the database is full
        if doc.get("_id"):
            _drop(doc["_id"])
        raise GameError(507, "BACKUP_FAILED", f"Copia non riuscita: {err}")
    _prune()
    return {"id": str(doc["_id"]), "at": doc["at"], "kind": kind, "reason": reason, "counts": doc["counts"]}


def _prune() -> None:
    """Only the copies that should exist: the newest automatic one and the newest 5 manual ones. Anything else goes."""
    db = get_db()
    keep = {"automatico": 1, "manuale": MANUAL_KEEP}
    seen = {"automatico": 0, "manuale": 0}
    for b in db.backups.find({}, sort=[("at", -1)], projection={"_id": 1, "kind": 1, "reason": 1}):
        kind = _kind(b)
        if kind in keep and seen[kind] < keep[kind]:
            seen[kind] += 1
        else:
            _drop(b["_id"])


def _drop(backup_id) -> None:
    db = get_db()
    db.backup_chunks.delete_many({"backup_id": backup_id})
    db.backups.delete_one({"_id": backup_id})


def _text(b: dict) -> str:
    """The whole copy as JSON text: joined from its pieces (or, for the first copies, from the record itself)."""
    if not b.get("chunked"):
        return b.get("data", "{}")
    return "".join(c["text"] for c in get_db().backup_chunks.find({"backup_id": b["_id"]}, sort=[("n", 1)]))


def _kind(b: dict) -> str | None:
    if b.get("kind") in ("automatico", "manuale"):
        return b["kind"]
    if not b.get("kind") and b.get("reason") in ("automatico", "manuale"):  # copies from the first version
        return b["reason"]
    return None


_auto_lock = threading.Lock()


def auto_snapshot() -> None:
    """Called by reports, the scoreboard and the admin page: after 13:00, if today's copy is missing, it is made
    (and replaces yesterday's). The site sleeps when nobody uses it, so the copy is made at the first visit after 13:00."""
    current = now().astimezone(ROME)
    due = datetime.combine(current.date(), AUTO_AT, tzinfo=ROME)
    if current < due:
        return
    if not _auto_lock.acquire(blocking=False):  # another request is already making it
        return
    try:
        last = [b for b in get_db().backups.find({}, sort=[("at", -1)], projection={"at": 1, "kind": 1, "reason": 1}) if _kind(b) == "automatico"][:1]
        if not last or last[0]["at"] < due:
            snapshot("copia delle 13", "automatico")
    except Exception:  # noqa: BLE001 - a failed copy never blocks the game
        pass
    finally:
        _auto_lock.release()


def _restore(data: dict) -> dict:
    db = get_db()
    if not isinstance(data, dict) or "trainers" not in data or "reports" not in data:
        raise GameError(422, "INVALID_BACKUP", "Non è un file di backup del gioco.")
    for name, docs in data.items():
        if name in SKIP:
            continue
        coll = getattr(db, name)
        coll.delete_many({})
        if docs:
            coll._run(coll._raw.insert_many, docs)
    return {"status": "restored", "counts": {k: len(v) for k, v in data.items()}}


@router.get("", summary="Le copie salvate")
def list_backups() -> list[dict]:
    auto_snapshot()
    _prune()
    return [{"id": str(b["_id"]), "at": b["at"], "kind": _kind(b), "reason": b.get("reason"), "counts": b.get("counts", {})}
            for b in get_db().backups.find({}, sort=[("at", -1)], projection={"data": 0})]


@router.post("", summary="Fa subito una copia")
def make_backup() -> dict:
    return snapshot("fatta dall'admin", "manuale")


@router.get("/{backup_id}/download", summary="Scarica una copia come file JSON")
def download(backup_id: str) -> Response:
    b = get_db().backups.find_one({"_id": oid(backup_id, "BACKUP")})
    if b is None:
        raise GameError(404, "BACKUP_NOT_FOUND", "Copia non trovata.")
    name = f"gceb-backup-{b['at'].astimezone(ZoneInfo("Europe/Rome")).strftime('%Y%m%d-%H%M')}.json"
    return Response(_text(b), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.post("/{backup_id}/restore", summary="Ripristina una copia salvata (prima ne fa una dello stato attuale)")
def restore(backup_id: str) -> dict:
    b = get_db().backups.find_one({"_id": oid(backup_id, "BACKUP")})
    if b is None:
        raise GameError(404, "BACKUP_NOT_FOUND", "Copia non trovata.")
    return _restore(json_util.loads(_text(b)))


@router.post("/upload", summary="Ripristina da un file di backup scaricato prima")
async def restore_file(request: Request) -> dict:
    try:  # the body is the downloaded JSON file as it is
        data = json_util.loads((await request.body()).decode("utf-8"))
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
        raise GameError(422, "INVALID_BACKUP", "Il file non è un backup valido.")
    return _restore(data)
