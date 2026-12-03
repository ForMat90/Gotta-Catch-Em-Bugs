"""Runtime settings, all read from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache


def _list(name: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, "").split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    mongodb_uri: str = field(default_factory=lambda: os.getenv("MONGODB_URI", "").strip())
    mongodb_db: str = field(default_factory=lambda: os.getenv("MONGODB_DB", "gotta_bugs"))
    jwt_secret: str = field(default_factory=lambda: os.getenv("JWT_SECRET") or "local-dev-secret-change-me-please-32b")
    jwt_expire_minutes: int = field(default_factory=lambda: int(os.getenv("JWT_EXPIRE_MINUTES", "480")))
    admin_email: str = field(default_factory=lambda: os.getenv("ADMIN_EMAIL", "admin@gottacatchembugs.local").lower())
    admin_password: str = field(default_factory=lambda: os.getenv("ADMIN_PASSWORD") or "admin-bugs-2026")
    allowed_email_domain: str = field(default_factory=lambda: os.getenv("ALLOWED_EMAIL_DOMAIN", "").strip().lower().lstrip("@"))
    event_timezone: str = field(default_factory=lambda: os.getenv("EVENT_TIMEZONE", "Europe/Rome"))
    event_start_hour: int = field(default_factory=lambda: int(os.getenv("EVENT_START_HOUR", "15")))
    event_end_hour: int = field(default_factory=lambda: int(os.getenv("EVENT_END_HOUR", "16")))
    cors_origins: list[str] = field(default_factory=lambda: _list("CORS_ORIGINS") or ["*"])


@lru_cache
def get_settings() -> Settings:
    return Settings()
