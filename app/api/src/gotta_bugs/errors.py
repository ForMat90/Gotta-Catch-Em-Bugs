"""One error shape for the whole API: {"code": "...", "detail": "..."}."""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse


class GameError(Exception):
    def __init__(self, status_code: int, code: str, detail: str):
        self.status_code = status_code
        self.code = code
        self.detail = detail


async def game_error_handler(_: Request, exc: GameError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"code": exc.code, "detail": exc.detail})
