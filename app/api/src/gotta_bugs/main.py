"""FastAPI application: `uvicorn gotta_bugs.main:app`."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from . import __version__
from .config import get_settings
from .db import Base, SessionLocal, engine
from .errors import GameError, game_error_handler
from .models import Trainer
from .routers import admin, auth, battles, bugdex, challenges, encounters, leaderboard, legendary, system, team
from .security import hash_password


def init_db() -> None:
    Base.metadata.create_all(engine)
    settings = get_settings()
    with SessionLocal() as db:
        if db.scalar(select(Trainer).where(Trainer.username == settings.admin_username)) is None:
            db.add(Trainer(username=settings.admin_username, role="admin",
                           password_hash=hash_password(settings.admin_password)))
            db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Gotta Catch 'Em Bugs",
        version=__version__,
        description="Cattura i bug, mettili in squadra, falli combattere. Un gioco fatto per essere testato.",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_origins,
                       allow_methods=["*"], allow_headers=["*"])
    app.add_exception_handler(GameError, game_error_handler)
    for module in (system, auth, bugdex, encounters, team, battles, legendary, challenges, leaderboard, admin):
        app.include_router(module.router, prefix="/api")

    # Optional: serve the web frontend from the API too (handy for a quick local run).
    web_dir = os.getenv("WEB_DIR")
    if web_dir and Path(web_dir).is_dir():
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


app = create_app()
