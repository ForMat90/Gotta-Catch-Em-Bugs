"""Password hashing (PBKDF2, standard library) and JWT tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import get_settings
from .db import get_db, oid
from .errors import GameError

ITERATIONS = 60_000
ALGORITHM = "HS256"
bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return f"{base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, digest_b64 = stored.split("$", 1)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), base64.b64decode(salt_b64), ITERATIONS)
    return hmac.compare_digest(digest, base64.b64decode(digest_b64))


def create_token(trainer: dict) -> tuple[str, int]:
    settings = get_settings()
    expires_in = settings.jwt_expire_minutes * 60
    payload = {
        "sub": str(trainer["_id"]),
        "email": trainer["email"],
        "role": trainer["role"],
        "exp": datetime.now(timezone.utc) + timedelta(seconds=expires_in),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM), expires_in


SESSION_COOKIE = "gceb_session"


def current_trainer(request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    token = credentials.credentials if credentials else None
    # Logged in on the site: a GET opened from the address bar uses the login cookie. Only reads (GET):
    # anything that changes data still wants the Authorization header, so another site cannot act for you.
    if token is None and request.method == "GET":
        token = request.cookies.get(SESSION_COOKIE)
    if token is None:
        raise GameError(401, "NOT_AUTHENTICATED", "Serve un token: fai login sul sito (per le GET dal browser basta) "
                        "oppure usa 'Authorization: Bearer <token>'.")
    try:
        payload = jwt.decode(token, get_settings().jwt_secret, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise GameError(401, "TOKEN_EXPIRED", "Il token è scaduto, rifai login.")
    except jwt.PyJWTError:
        raise GameError(401, "INVALID_TOKEN", "Token non valido.")
    trainer = get_db().trainers.find_one({"_id": oid(payload["sub"], "TRAINER")})
    if trainer is None:
        raise GameError(401, "INVALID_TOKEN", "L'allenatore di questo token non esiste più.")
    if is_outsider(trainer):
        raise GameError(403, "NOT_COMPANY_EMAIL", OUTSIDER_MESSAGE)
    return trainer


def is_outsider(trainer: dict) -> bool:
    """A player account made with a non-company email: it proves the ACC-01 bug, but nobody can play with it."""
    domain = get_settings().company_email_domain
    if not domain or trainer.get("role") == "admin":
        return False
    host = (trainer.get("email") or "").rsplit("@", 1)[-1]
    return domain not in host and host != "loadtest.local"


OUTSIDER_MESSAGE = ("Il sito ha accettato una email che non è aziendale: è un bug! Con questa utenza non si gioca. "
                    "Ora entra con la tua utenza aziendale e segnalalo da «Segnala un bug».")


def admin_trainer(trainer: dict = Depends(current_trainer)) -> dict:
    if trainer.get("role") != "admin":
        raise GameError(403, "FORBIDDEN", "Serve il ruolo admin.")
    return trainer
