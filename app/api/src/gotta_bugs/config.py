"""Runtime settings, all read from environment variables."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from functools import lru_cache


def _list(name: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, "").split(",") if item.strip()]


_DEV_SECRET = "local-dev-secret-change-me-please-32b"


def _jwt_secret() -> str:
    """Online the token secret must never be the public one in this code: without JWT_SECRET a random one is used
    (tokens then last until the next restart)."""
    value = os.getenv("JWT_SECRET", "").strip()
    if os.getenv("RENDER") and (not value or value == _DEV_SECRET or len(value) < 32):
        print("ATTENZIONE: JWT_SECRET mancante o debole su Render: uso un segreto casuale.")
        return secrets.token_urlsafe(48)
    return value or _DEV_SECRET


@dataclass(frozen=True)
class Settings:
    mongodb_uri: str = field(default_factory=lambda: os.getenv("MONGODB_URI", "").strip())
    mongodb_db: str = field(default_factory=lambda: os.getenv("MONGODB_DB", "gotta_bugs"))
    jwt_secret: str = field(default_factory=lambda: _jwt_secret())
    jwt_expire_minutes: int = field(default_factory=lambda: int(os.getenv("JWT_EXPIRE_MINUTES", "480")))
    admin_email: str = field(default_factory=lambda: os.getenv("ADMIN_EMAIL", "admin@gottacatchembugs.local").lower())
    admin_password: str = field(default_factory=lambda: os.getenv("ADMIN_PASSWORD") or "admin-bugs-2026")
    allowed_email_domain: str = field(default_factory=lambda: os.getenv("ALLOWED_EMAIL_DOMAIN", "").strip().lower().lstrip("@"))
    # Registration still accepts any email (that is a bug of ACC-01), but only company accounts can play.
    company_email_domain: str = field(default_factory=lambda: os.getenv("COMPANY_EMAIL_DOMAIN", "aesys").strip().lower().lstrip("@"))
    event_timezone: str = field(default_factory=lambda: os.getenv("EVENT_TIMEZONE", "Europe/Rome"))
    # Heisenbug hunt windows, local time: "HH:MM-HH:MM,HH:MM-HH:MM,..."
    event_windows: str = field(default_factory=lambda: os.getenv("EVENT_WINDOWS", "10:30-11:00,14:00-14:30,16:30-17:00"))
    cors_origins: list[str] = field(default_factory=lambda: _list("CORS_ORIGINS") or ["*"])


@lru_cache
def get_settings() -> Settings:
    return Settings()
