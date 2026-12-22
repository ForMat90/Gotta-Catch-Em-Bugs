"""MongoDB access.

With MONGODB_URI set (e.g. MongoDB Atlas, or mongodb://localhost:27017) the real
server is used. Without it the game runs on an in-memory database: perfect for a
quick local copy, but the data is lost when the server stops.
"""

from __future__ import annotations

import threading
from functools import lru_cache
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId

from .config import get_settings
from .errors import GameError


# Every write bumps its collection's version: a cached answer built on a collection is reused only while
# that collection is unchanged. The site runs in one process, so this is enough (and each answer also expires).
_versions: dict[str, int] = {}
_answers: dict[str, tuple] = {}


def bump(name: str | None = None) -> None:
    if name is None:
        for k in list(_versions):
            _versions[k] += 1
        _answers.clear()
    else:
        _versions[name] = _versions.get(name, 0) + 1


def cached(key: str, collections: tuple[str, ...], build, ttl: float = 20.0):
    import time
    stamp = tuple(_versions.get(c, 0) for c in collections)
    hit = _answers.get(key)
    if hit and hit[0] == stamp and time.monotonic() - hit[1] < ttl:
        return hit[2]
    value = build()
    _answers[key] = (stamp, time.monotonic(), value)
    return value


class Collection:
    """A thin wrapper so the rest of the code only uses a small, well-known set of calls."""

    def __init__(self, raw, lock: threading.RLock | None):
        self._raw = raw
        self._lock = lock
        self._name = raw.name

    def _write(self, fn, *args, **kwargs):
        try:
            return self._run(fn, *args, **kwargs)
        finally:
            bump(self._name)

    def _run(self, fn, *args, **kwargs):
        if self._lock is None:
            return fn(*args, **kwargs)
        with self._lock:
            return fn(*args, **kwargs)

    def find_one(self, filter: dict, **kw) -> dict | None:
        return self._run(self._raw.find_one, filter, **kw)

    def find(self, filter: dict | None = None, *, sort: list | None = None, limit: int = 0,
             projection: dict | None = None) -> list[dict]:
        def go():
            cursor = self._raw.find(filter or {}, projection)
            if sort:
                cursor = cursor.sort(sort)
            if limit:
                cursor = cursor.limit(limit)
            return list(cursor)
        return self._run(go)

    def insert_one(self, doc: dict) -> Any:
        return self._write(self._raw.insert_one, doc).inserted_id

    def update_one(self, filter: dict, update: dict, upsert: bool = False):
        return self._write(self._raw.update_one, filter, update, upsert=upsert)

    def update_many(self, filter: dict, update: dict):
        return self._write(self._raw.update_many, filter, update)

    def delete_one(self, filter: dict):
        return self._write(self._raw.delete_one, filter)

    def delete_many(self, filter: dict):
        return self._write(self._raw.delete_many, filter)

    def count(self, filter: dict | None = None) -> int:
        return self._run(self._raw.count_documents, filter or {})

    def create_index(self, keys, **kw):
        return self._run(self._raw.create_index, keys, **kw)


class Database:
    def __init__(self, raw_db, lock: threading.RLock | None):
        self._raw_db = raw_db
        self._lock = lock
        self._cache: dict[str, Collection] = {}

    def __getattr__(self, name: str) -> Collection:
        if name.startswith("_"):
            raise AttributeError(name)
        if name not in self._cache:
            self._cache[name] = Collection(self._raw_db[name], self._lock)
        return self._cache[name]

    @property
    def in_memory(self) -> bool:
        return self._lock is not None

    def ping(self) -> None:
        if not self.in_memory:
            self._raw_db.client.admin.command("ping")


@lru_cache
def get_db() -> Database:
    settings = get_settings()
    if settings.mongodb_uri:
        from pymongo import MongoClient

        client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=8000, maxPoolSize=50, tz_aware=True)
        return Database(client[settings.mongodb_db], None)
    import mongomock

    return Database(mongomock.MongoClient(tz_aware=True)[settings.mongodb_db], threading.RLock())


def oid(value: str, what: str = "RISORSA") -> ObjectId:
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        raise GameError(404, f"{what}_NOT_FOUND", "Identificativo non valido.")


def sid(value: ObjectId | None) -> str | None:
    return str(value) if value is not None else None
