from __future__ import annotations

import os
import time

import yaml
from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from .. import __version__, metrics
from ..db import get_db

router = APIRouter(tags=["system"])
# Changes at every deploy: an open page compares it and reloads, so it never mixes old pages with a new server.
BUILD = (os.getenv("RENDER_GIT_COMMIT") or str(int(time.time())))[:12]


@router.get("/health", summary="Stato del servizio e del database")
def health() -> dict:
    db = get_db()
    db.ping()
    return {"status": "ok", "database": "in-memory" if db.in_memory else "mongodb", "version": __version__, "build": BUILD}


@router.get("/metrics", summary="Richieste in corso e servite, per endpoint (utile nei test di carico)")
def get_metrics() -> dict:
    return metrics.snapshot()


@router.get("/openapi.yaml", summary="La specifica OpenAPI in YAML (per Postman, Insomnia, Bruno...)",
            response_class=PlainTextResponse)
def openapi_yaml(request: Request) -> PlainTextResponse:
    spec = request.app.openapi()
    return PlainTextResponse(yaml.safe_dump(spec, sort_keys=False, allow_unicode=True), media_type="application/yaml",
                             headers={"Content-Disposition": 'attachment; filename="gotta-catch-em-bugs.openapi.yaml"'})
