from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import __version__, bugs
from ..db import get_db

router = APIRouter(tags=["system"])


@router.get("/health", summary="Stato del servizio e del database")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok", "version": __version__}


@router.get("/config", summary="Configurazione pubblica letta dal frontend")
def config() -> dict:
    active = bugs.active_bugs()
    return {
        "version": __version__,
        "bug_mode": bool(active),
        "planted_bugs": len(active),
        "web_bugs": [b for b in active if b in bugs.WEB_BUGS],
    }
