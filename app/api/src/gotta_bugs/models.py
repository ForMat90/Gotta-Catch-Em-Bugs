"""Database tables."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class Trainer(Base):
    __tablename__ = "trainers"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256))
    role: Mapped[str] = mapped_column(String(16), default="trainer")
    points: Mapped[int] = mapped_column(Integer, default=0)
    wins: Mapped[int] = mapped_column(Integer, default=0)
    losses: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    bugmons: Mapped[list["OwnedBugmon"]] = relationship(back_populates="trainer", cascade="all, delete-orphan")


class OwnedBugmon(Base):
    __tablename__ = "owned_bugmons"

    id: Mapped[int] = mapped_column(primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    species_id: Mapped[int] = mapped_column(Integer)
    nickname: Mapped[str | None] = mapped_column(String(32), nullable=True)
    base_level: Mapped[int] = mapped_column(Integer)
    xp: Mapped[int] = mapped_column(Integer, default=0)
    caught_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    trainer: Mapped[Trainer] = relationship(back_populates="bugmons")


class Encounter(Base):
    __tablename__ = "encounters"

    id: Mapped[int] = mapped_column(primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    species_id: Mapped[int] = mapped_column(Integer)
    level: Mapped[int] = mapped_column(Integer)
    seed: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="OPEN")  # OPEN | CAUGHT | FLED
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Battle(Base):
    __tablename__ = "battles"

    id: Mapped[int] = mapped_column(primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    bugmon_id: Mapped[int] = mapped_column(ForeignKey("owned_bugmons.id", ondelete="CASCADE"))
    enemy_species_id: Mapped[int] = mapped_column(Integer)
    enemy_level: Mapped[int] = mapped_column(Integer)
    player_hp: Mapped[int] = mapped_column(Integer)
    enemy_hp: Mapped[int] = mapped_column(Integer)
    seed: Mapped[str] = mapped_column(String(64))
    turn: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="ONGOING")  # ONGOING | WON | LOST
    log: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Challenge(Base):
    __tablename__ = "challenges"

    id: Mapped[int] = mapped_column(primary_key=True)
    challenger_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    opponent_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"), index=True)
    challenger_bugmon_id: Mapped[int] = mapped_column(ForeignKey("owned_bugmons.id", ondelete="CASCADE"))
    opponent_bugmon_id: Mapped[int | None] = mapped_column(ForeignKey("owned_bugmons.id", ondelete="CASCADE"), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="PENDING")  # PENDING | DONE | DECLINED
    winner_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    seed: Mapped[str] = mapped_column(String(64))
    log: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LegendaryClaim(Base):
    """One row per legendary species. The primary key is what keeps it unique."""

    __tablename__ = "legendary_claims"

    species_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trainer_id: Mapped[int] = mapped_column(ForeignKey("trainers.id", ondelete="CASCADE"))
    claimed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
