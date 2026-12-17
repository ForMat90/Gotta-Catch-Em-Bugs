"""Backups of the game data (admin only): automatic snapshots kept in the database, download and restore.

Screenshots of the reports are left out (they are heavy); everything else is in: players, Bugmon, reports, points, settings.
"""
from __future__ import annotations

import json
import threading
from datetime import timedelta
from zoneinfo import ZoneInfo

from bson import json_util
from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response

from ..db import get_db, oid
from ..errors import GameError
from ..security import admin_trainer
from ..services import now

router = APIRouter(prefix="/admin/backups", tags=["admin"], dependencies=[Depends(admin_trainer)], include_in_schema=False)

# Left out: the copies themselves, the screenshots, and the throwaway records that load tests pile up.
SKIP = {"backups", "report_images", "encounters", "battles", "legendary_attempts", "system.indexes"}
# Three separate groups of 5 copies: one never pushes out the others. In each group the oldest copy goes first.
KEEP = 5
AUTO_EVERY = timedelta(days=1)  # the automatic copy: once a day
KINDS = ("automatico", "manuale", "sicurezza")  # sicurezza = made by the site itself before a reset, a delete or a restore


def _collections(db) -> list[str]:
    return sorted(n for n in db._raw_db.list_collection_names() if n not in SKIP)


def _dump(db) -> dict:
    return {name: getattr(db, name).find({}) for name in _collections(db)}


def snapshot(reason: str, kind: str = "sicurezza") -> dict:
    """Save a copy of the game data in the database: the last KEEP of each kind stay."""
    db = get_db()
    data = _dump(db)
    doc = {"at": now(), "kind": kind, "reason": reason, "counts": {k: len(v) for k, v in data.items()}, "data": json_util.dumps(data)}
    try:
        doc["_id"] = db.backups.insert_one(doc)
    except Exception as err:  # noqa: BLE001 - e.g. a copy bigger than what one MongoDB record can hold
        raise GameError(507, "BACKUP_FAILED", f"Copia non riuscita: {err}")
    for old in db.backups.find(_of_kind(kind), sort=[("at", -1)], projection={"_id": 1})[KEEP:]:
        db.backups.delete_one({"_id": old["_id"]})
    return {"id": str(doc["_id"]), "at": doc["at"], "kind": kind, "reason": reason, "counts": doc["counts"]}


def _of_kind(kind: str) -> dict:
    # copies made before the groups existed: the automatic ones count as automatic, the rest by their reason
    if kind == "automatico":
        return {"$or": [{"kind": "automatico"}, {"kind": {"$exists": False}, "reason": "automatico"}]}
    if kind == "manuale":
        return {"$or": [{"kind": "manuale"}, {"kind": {"$exists": False}, "reason": "manuale"}]}
    return {"$or": [{"kind": "sicurezza"}, {"kind": {"$exists": False}, "reason": {"$nin": ["automatico", "manuale"]}}]}


_auto_lock = threading.Lock()


def auto_snapshot() -> None:
    """Called by reports, the scoreboard and the admin page: one automatic copy a day. A failure never blocks the game."""
    if not _auto_lock.acquire(blocking=False):  # another request is already making it
        return
    try:
        last = get_db().backups.find(_of_kind("automatico"), sort=[("at", -1)], limit=1, projection={"at": 1})
        if not last or now() - last[0]["at"] > AUTO_EVERY:
            snapshot("copia del giorno", "automatico")
    except Exception:  # noqa: BLE001
        pass
    finally:
        _auto_lock.release()


def _restore(data: dict) -> dict:
    db = get_db()
    if not isinstance(data, dict) or "trainers" not in data or "reports" not in data:
        raise GameError(422, "INVALID_BACKUP", "Non è un file di backup del gioco.")
    snapshot("prima del ripristino")  # the restore itself can be undone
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
    out = []
    for kind in KINDS:
        out += [{"id": str(b["_id"]), "at": b["at"], "kind": kind, "reason": b.get("reason"), "counts": b.get("counts", {})}
                for b in get_db().backups.find(_of_kind(kind), sort=[("at", -1)], projection={"data": 0})]
    return out


@router.post("", summary="Fa subito una copia")
def make_backup() -> dict:
    return snapshot("fatta dall'admin", "manuale")


@router.get("/{backup_id}/download", summary="Scarica una copia come file JSON")
def download(backup_id: str) -> Response:
    b = get_db().backups.find_one({"_id": oid(backup_id, "BACKUP")})
    if b is None:
        raise GameError(404, "BACKUP_NOT_FOUND", "Copia non trovata.")
    name = f"gceb-backup-{b['at'].astimezone(ZoneInfo("Europe/Rome")).strftime('%Y%m%d-%H%M')}.json"
    return Response(b["data"], media_type="application/json", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.post("/{backup_id}/restore", summary="Ripristina una copia salvata (prima ne fa una dello stato attuale)")
def restore(backup_id: str) -> dict:
    b = get_db().backups.find_one({"_id": oid(backup_id, "BACKUP")})
    if b is None:
        raise GameError(404, "BACKUP_NOT_FOUND", "Copia non trovata.")
    return _restore(json_util.loads(b["data"]))


@router.post("/upload", summary="Ripristina da un file di backup scaricato prima")
async def restore_file(request: Request) -> dict:
    try:  # the body is the downloaded JSON file as it is
        data = json_util.loads((await request.body()).decode("utf-8"))
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
        raise GameError(422, "INVALID_BACKUP", "Il file non è un backup valido.")
    return _restore(data)
