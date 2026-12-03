"""Request metrics: how many requests are in flight right now, per endpoint.

Exposed at /api/metrics so the performance team can watch the server while testing.
"""

from __future__ import annotations

import re
import threading
from collections import defaultdict

from starlette.middleware.base import BaseHTTPMiddleware

_ID = re.compile(r"/(?:[0-9a-f]{24}|\d+)(?=/|$)")
_lock = threading.Lock()
_active: dict[str, int] = defaultdict(int)
_total: dict[str, int] = defaultdict(int)


def key_for(method: str, path: str) -> str:
    return f"{method} {_ID.sub('/{id}', path)}"


def active(key: str) -> int:
    return _active.get(key, 0)


def served(key: str) -> int:
    return _total.get(key, 0)


def snapshot() -> dict:
    with _lock:
        return {"in_flight": dict(_active), "served": dict(_total)}


class InFlightMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        key = key_for(request.method, request.url.path)
        with _lock:
            _active[key] += 1
            _total[key] += 1
        try:
            return await call_next(request)
        finally:
            with _lock:
                _active[key] -= 1


def active_prefix(prefix: str) -> int:
    return sum(v for k, v in list(_active.items()) if k.startswith(prefix))
