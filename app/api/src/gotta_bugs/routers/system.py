from __future__ import annotations

import yaml
from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from .. import __version__, metrics
from ..db import get_db

router = APIRouter(tags=["system"])


@router.get("/health", summary="Stato del servizio e del database")
def health() -> dict:
    db = get_db()
    db.ping()
    return {"status": "ok", "database": "in-memory" if db.in_memory else "mongodb", "version": __version__}


@router.get("/metrics", summary="Richieste in corso e servite, per endpoint (utile nei test di carico)")
def get_metrics() -> dict:
    return metrics.snapshot()


@router.get("/openapi.yaml", summary="La specifica OpenAPI in YAML (per Postman, Insomnia, Bruno...)",
            response_class=PlainTextResponse)
def openapi_yaml(request: Request) -> PlainTextResponse:
    spec = request.app.openapi()
    return PlainTextResponse(yaml.safe_dump(spec, sort_keys=False, allow_unicode=True), media_type="application/yaml",
                             headers={"Content-Disposition": 'attachment; filename="gotta-catch-em-bugs.openapi.yaml"'})
