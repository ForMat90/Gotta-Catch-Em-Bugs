"""FastAPI application: `uvicorn gotta_bugs.main:app` (or `python run.py`)."""

from __future__ import annotations

import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import __version__
from .config import get_settings
from .db import get_db
from .errors import GameError, game_error_handler
from .game import data
from .metrics import InFlightMiddleware
from .routers import (admin, auth, battles, bugdex, challenges, contest, encounters, leaderboard, legendary, loadtest,
                      system, team)
from .security import hash_password
from .services import add_bugmon, now


def init_db() -> None:
    db = get_db()
    settings = get_settings()
    db.trainers.create_index("email")
    db.bugmons.create_index("owner_id")
    db.reports.create_index("squad")
    if db.trainers.find_one({"email": settings.admin_email}) is None:
        db.trainers.insert_one({"email": settings.admin_email, "password_hash": hash_password(settings.admin_password),
                                "name": "Admin", "squad": None, "role": "admin", "points": 0, "wins": 0, "losses": 0,
                                "bugmon_ids": [], "created_at": now()})
    if db.trainers.find_one({"system": True}) is None:
        ghost = {"email": "ghost@system.local", "password_hash": hash_password(secrets.token_hex(16)),
                 "name": "#" * 10, "squad": None, "role": "trainer", "system": True, "points": 0, "wins": 0,
                 "losses": 0, "bugmon_ids": [], "created_at": now()}
        ghost["_id"] = db.trainers.insert_one(ghost)
        add_bugmon(ghost["_id"], data.species_by_slug("ghost-404").id, 7)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Gotta Catch 'Em Bugs",
        version=__version__,
        description="Cattura i bug, mettili in squadra, falli combattere. Un gioco fatto per essere testato.\n\n"
                    "Autenticazione: `POST /api/auth/login` con email e password, poi il token in "
                    "`Authorization: Bearer <token>` (pulsante **Authorize** qui sopra).",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(InFlightMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_origins, allow_methods=["*"], allow_headers=["*"])
    app.add_exception_handler(GameError, game_error_handler)
    for module in (system, auth, bugdex, encounters, team, battles, challenges, leaderboard, legendary, contest,
                   loadtest, admin):
        app.include_router(module.router, prefix="/api")

    web_dir = os.getenv("WEB_DIR")
    if web_dir and Path(web_dir).is_dir():
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


app = create_app()
