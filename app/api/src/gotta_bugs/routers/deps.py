"""Helpers shared by the routers."""

from __future__ import annotations

import secrets

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import bugs
from ..errors import GameError
from ..game import data
from ..models import OwnedBugmon, Trainer


def new_seed(seed: str | None) -> str:
    return seed if seed else secrets.token_hex(8)


def team_size(db: Session, trainer: Trainer) -> int:
    return db.scalar(select(func.count()).select_from(OwnedBugmon).where(OwnedBugmon.trainer_id == trainer.id)) or 0


def ensure_team_has_room(db: Session, trainer: Trainer) -> None:
    if team_size(db, trainer) >= data.TEAM_MAX_SIZE:
        raise GameError(409, "TEAM_FULL", f"Il team ha già {data.TEAM_MAX_SIZE} Bugmon: liberane uno prima.")


def own_bugmon(db: Session, trainer: Trainer, bugmon_id: int) -> OwnedBugmon:
    bugmon = db.get(OwnedBugmon, bugmon_id)
    if bugmon is None or bugmon.trainer_id != trainer.id:
        raise GameError(404, "BUGMON_NOT_FOUND", "Questo Bugmon non è nel tuo team.")
    return bugmon


def type_chart():
    """The effectiveness function used everywhere, so the planted bug is consistent."""
    if not bugs.is_on("type-chart"):
        return data.effectiveness

    def chart(attacker: data.BugType, defender: data.BugType) -> float:
        if attacker == data.BugType.CONCURRENCY and defender == data.BugType.MEMORY:
            return data.NEUTRAL
        return data.effectiveness(attacker, defender)
    return chart
