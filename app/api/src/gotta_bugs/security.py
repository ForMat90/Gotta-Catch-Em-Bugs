"""Password hashing (PBKDF2, standard library) and JWT tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .errors import GameError
from .models import Trainer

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


def create_token(trainer: Trainer) -> tuple[str, int]:
    settings = get_settings()
    expires_in = settings.jwt_expire_minutes * 60
    payload = {
        "sub": str(trainer.id),
        "username": trainer.username,
        "role": trainer.role,
        "exp": datetime.now(timezone.utc) + timedelta(seconds=expires_in),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM), expires_in


def current_trainer(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Trainer:
    if credentials is None:
        raise GameError(401, "NOT_AUTHENTICATED", "Serve un token: fai login e usa 'Authorization: Bearer <token>'.")
    try:
        payload = jwt.decode(credentials.credentials, get_settings().jwt_secret, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise GameError(401, "TOKEN_EXPIRED", "Il token è scaduto, rifai login.")
    except jwt.PyJWTError:
        raise GameError(401, "INVALID_TOKEN", "Token non valido.")
    trainer = db.get(Trainer, int(payload["sub"]))
    if trainer is None:
        raise GameError(401, "INVALID_TOKEN", "L'allenatore di questo token non esiste più.")
    return trainer


def admin_trainer(trainer: Trainer = Depends(current_trainer)) -> Trainer:
    if trainer.role != "admin":
        raise GameError(403, "FORBIDDEN", "Serve il ruolo admin.")
    return trainer
