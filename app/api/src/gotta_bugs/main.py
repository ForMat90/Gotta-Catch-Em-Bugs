"""FastAPI application: `uvicorn gotta_bugs.main:app` (or `python run.py`)."""

from __future__ import annotations

import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import __version__
from .config import get_settings
from .db import get_db
from .errors import GameError, game_error_handler
from .game import data
from .metrics import InFlightMiddleware
from .routers import (admin, auth, backup, emporio, battles, bugdex, centro, challenges, contest, encounters, leaderboard, legendary, loadtest,
                      system, team)
from .npc import seed_npcs
from .security import hash_password

SYSTEM_TRAINERS = [
    {"email": "ghost@system.local", "name": "Niccolò Città", "species": "ghost-404", "level": 7, "bully": False},
    {"email": "bully@system.local", "name": "Gennaro Bullo", "species": "deadlock", "level": 40, "bully": True},
]


class NoCacheStaticFiles(StaticFiles):
    """The page always asks for fresh files, so an update is visible without clearing the browser cache."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response
from .services import add_bugmon, now


def init_db() -> None:
    db = get_db()
    settings = get_settings()
    # A bonus bug found after another squad was worth +3 before: now +10 (only those still at +3)
    from . import rules
    for r in db.reports.find({"phase": 1, "status": "CONFIRMED", "late": True, "points": 3}):
        if rules.is_bonus(r.get("fingerprint")):
            db.reports.update_one({"_id": r["_id"]}, {"$set": {"points": 10}})
    # Pairs that hide a bug since 22/12 (EMP:EMP-08, the tree that moves; TRG:G-02, the bar out of its box):
    # the WRONG reports sent on them are judged again, in the order they were sent.
    from .routers.contest import score_phase1
    fixed = [rules.fingerprint("EMP", "EMP-08"), rules.fingerprint("TRG", "G-02")]
    for r in db.reports.find({"phase": 1, "status": {"$in": ["WRONG", "NO_CODE"]}, "fingerprint": {"$in": fixed},
                              "manual": {"$ne": True}}, sort=[("created_at", 1)]):
        update = {"decided_at": r.get("created_at")}
        score_phase1(db, update, r["fingerprint"], "f", r["squad"], r["section"])
        db.reports.update_one({"_id": r["_id"]}, {"$set": update})
    # one copy, one Bugmon: outfits put on before this rule lose the extra copies
    from .routers.emporio import fix_outfits
    for t in db.trainers.find({"coins_started": True}, projection={"_id": 1}):
        fix_outfits(t["_id"])
    db.trainers.create_index("email")
    db.bugmons.create_index("owner_id")
    db.reports.create_index("squad")
    # The copies are big records: without these indexes MongoDB would have to sort them in memory (32 MB at most).
    db.backups.create_index("at")
    db.backup_chunks.create_index([("backup_id", 1), ("n", 1)])
    password = settings.admin_password
    if os.getenv("RENDER") and not os.getenv("ADMIN_PASSWORD"):
        # Online without ADMIN_PASSWORD the public default must never work.
        password = secrets.token_urlsafe(24)
        print("ATTENZIONE: ADMIN_PASSWORD non impostata su Render: l'account admin resta bloccato finché non la imposti.")
    admin = db.trainers.find_one({"email": settings.admin_email})
    if admin is None:
        db.trainers.insert_one({"email": settings.admin_email, "password_hash": hash_password(password),
                                "name": "Admin", "squad": None, "role": "admin", "points": 0, "wins": 0, "losses": 0,
                                "bugmon_ids": [], "created_at": now()})
    elif os.getenv("ADMIN_PASSWORD"):
        # Changing ADMIN_PASSWORD on Render and redeploying changes the admin password.
        db.trainers.update_one({"_id": admin["_id"]}, {"$set": {"password_hash": hash_password(password), "role": "admin"}})
    seed_npcs(db)
    for preset in SYSTEM_TRAINERS:
        t = db.trainers.find_one({"email": preset["email"]})
        if t is None and preset["email"] == "ghost@system.local":
            t = db.trainers.find_one({"system": True, "email": "ghost@system.local"})
        if t is None:
            t = {"email": preset["email"], "password_hash": hash_password(secrets.token_hex(16)), "name": preset["name"],
                 "squad": None, "role": "trainer", "system": True, "bully": preset["bully"], "points": 0, "wins": 0,
                 "losses": 0, "bugmon_ids": [], "created_at": now()}
            t["_id"] = db.trainers.insert_one(t)
            add_bugmon(t["_id"], data.species_by_slug(preset["species"]).id, preset["level"])
        else:
            db.trainers.update_one({"_id": t["_id"]}, {"$set": {"name": preset["name"], "system": True, "bully": preset["bully"]}})
        # Preset trainers never grow: their Bugmon stay at the starting level.
        db.bugmons.update_many({"owner_id": t["_id"]}, {"$set": {"xp": 0}})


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
    @app.middleware("http")
    async def security_headers(request, call_next):  # basic browser protections on every answer
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        return response

    app.add_middleware(InFlightMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_origins, allow_methods=["*"], allow_headers=["*"])
    app.add_exception_handler(GameError, game_error_handler)
    for module in (system, auth, bugdex, encounters, team, centro, battles, challenges, leaderboard, legendary, contest,
                   loadtest, admin, backup, emporio):
        app.include_router(module.router, prefix="/api")

    @app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
    def api_not_found(rest: str, request: Request):
        """Last API route: the address does not exist with this method. If it exists with another one, say which (405)."""
        from starlette.routing import Match, Mount
        allowed = sorted(m for m in ("GET", "POST", "PUT", "PATCH", "DELETE")  # the web site (Mount "/") and this route do not count
                         if any(getattr(r, "path", None) != "/api/{rest:path}" and not isinstance(r, Mount) and hasattr(r, "matches") and r.matches({"type": "http", "path": request.url.path, "root_path": "", "method": m,
                                                                     "headers": [], "query_string": b"", "app": app})[0] == Match.FULL
                                for r in app.routes))
        if allowed:
            return JSONResponse({"code": "METHOD_NOT_ALLOWED", "detail": f"/api/{rest} esiste solo con {', '.join(allowed)}, non con {request.method}. "
                                 "Dal browser si aprono solo le GET: le altre provale dalla pagina API (Swagger) o da codice."},
                                status_code=405, headers={"Allow": ", ".join(allowed)})
        return JSONResponse({"code": "NOT_FOUND", "detail": f"/api/{rest} non esiste: gli indirizzi giusti sono nella pagina API."},
                            status_code=404)

    web_dir = os.getenv("WEB_DIR")
    if web_dir and Path(web_dir).is_dir():
        app.mount("/", NoCacheStaticFiles(directory=web_dir, html=True), name="web")
    return app


app = create_app()
