"""Runtime settings, all read from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache


def _bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def _list(name: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, "").split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL") or "sqlite:///./gotta_bugs.db")
    jwt_secret: str = field(default_factory=lambda: os.getenv("JWT_SECRET", "local-dev-secret-change-me-please-32b"))
    jwt_expire_minutes: int = field(default_factory=lambda: int(os.getenv("JWT_EXPIRE_MINUTES", "120")))
    admin_username: str = field(default_factory=lambda: os.getenv("ADMIN_USERNAME", "professor-oak"))
    admin_password: str = field(default_factory=lambda: os.getenv("ADMIN_PASSWORD", "admin-bugs-2026"))
    bug_mode: bool = field(default_factory=lambda: _bool("BUG_MODE"))
    # Optional: enable only some planted bugs, e.g. BUGS=negative-hp,legendary-race
    bugs: list[str] = field(default_factory=lambda: _list("BUGS"))
    cors_origins: list[str] = field(default_factory=lambda: _list("CORS_ORIGINS") or ["*"])


@lru_cache
def get_settings() -> Settings:
    return Settings()
