"""Request and response models (what the OpenAPI docs at /docs show)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from .game import data, engine
from .models import OwnedBugmon

USERNAME_PATTERN = r"^[a-zA-Z0-9_-]+$"


# ------------------------------------------------------------------------ auth

class RegisterIn(BaseModel):
    # Length is validated in the router (see bugs.py: username-length).
    username: str = Field(pattern=USERNAME_PATTERN, examples=["ash-tester"])
    password: str = Field(min_length=8, max_length=64, examples=["catchemall1"])
    starter: Literal["null-pointer", "memory-leak", "div-storto"]


class LoginIn(BaseModel):
    username: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class TrainerOut(BaseModel):
    id: int
    username: str
    role: str
    points: int
    wins: int
    losses: int
    team_size: int
    created_at: datetime


# ---------------------------------------------------------------------- bugdex

class MoveOut(BaseModel):
    id: str
    name: str
    type: data.BugType
    power: int
    accuracy: int
    description: str


class SpeciesOut(BaseModel):
    id: int
    slug: str
    name: str
    type: data.BugType
    rarity: data.Rarity
    base_stats: dict[str, int]
    moves: list[MoveOut]
    color: str
    description: str


def species_out(s: data.Species) -> SpeciesOut:
    return SpeciesOut(
        id=s.id, slug=s.slug, name=s.name, type=s.type, rarity=s.rarity,
        base_stats={"hp": s.hp, "attack": s.attack, "defense": s.defense, "speed": s.speed},
        moves=[move_out(data.MOVES[m]) for m in s.moves],
        color=s.color, description=s.description,
    )


def move_out(m: data.Move) -> MoveOut:
    return MoveOut(id=m.id, name=m.name, type=m.type, power=m.power, accuracy=m.accuracy, description=m.description)


class EffectivenessOut(BaseModel):
    attacker: data.BugType
    defender: data.BugType
    multiplier: float


# ------------------------------------------------------------------- bugmons

class SpeciesRef(BaseModel):
    id: int
    slug: str
    name: str
    type: data.BugType
    rarity: data.Rarity
    color: str


class BugmonOut(BaseModel):
    id: int
    species: SpeciesRef
    nickname: str | None
    level: int
    xp: int
    stats: dict[str, int]
    moves: list[str]
    caught_at: datetime


def species_ref(s: data.Species) -> SpeciesRef:
    return SpeciesRef(id=s.id, slug=s.slug, name=s.name, type=s.type, rarity=s.rarity, color=s.color)


def bugmon_level(b: OwnedBugmon) -> int:
    return engine.level_for_xp(b.base_level, b.xp)


def bugmon_out(b: OwnedBugmon) -> BugmonOut:
    s = data.BUGDEX[b.species_id]
    level = bugmon_level(b)
    return BugmonOut(
        id=b.id, species=species_ref(s), nickname=b.nickname, level=level, xp=b.xp,
        stats=engine.stats_for(s, level), moves=list(s.moves), caught_at=b.caught_at,
    )


class NicknameIn(BaseModel):
    nickname: str | None = Field(default=None, max_length=32)


# ---------------------------------------------------------------- encounters

class EncounterIn(BaseModel):
    seed: str | None = Field(default=None, max_length=64, description="Stesso seed, stesso incontro.")


class EncounterOut(BaseModel):
    id: int
    species: SpeciesRef
    level: int
    seed: str
    status: str
    attempts: int
    attempts_left: int
    catch_chance: dict[str, float]


class CatchIn(BaseModel):
    ball: Literal["net", "debugger"] = "net"


class CatchOut(BaseModel):
    caught: bool
    status: str
    attempts_left: int
    message: str
    bugmon: BugmonOut | None = None


# ------------------------------------------------------------------ battles

class BattleIn(BaseModel):
    bugmon_id: int
    seed: str | None = Field(default=None, max_length=64)


class TurnIn(BaseModel):
    move: str


class Fighter(BaseModel):
    name: str
    species: SpeciesRef
    level: int
    hp: int
    max_hp: int
    moves: list[str]


class HitOut(BaseModel):
    attacker: str
    defender: str
    move: str
    hit: bool
    damage: int
    effectiveness: float
    critical: bool
    defender_hp: int


class BattleOut(BaseModel):
    id: int
    status: str
    turn: int
    seed: str
    player: Fighter
    enemy: Fighter
    log: list[HitOut]
    events: list[HitOut] = Field(default_factory=list, description="Solo i colpi dell'ultimo turno")
    xp_gained: int = 0


class FighterIn(BaseModel):
    species: str = Field(examples=["race-condition"])
    level: int = Field(ge=1, le=data.MAX_LEVEL)


class PredictIn(BaseModel):
    attacker: FighterIn
    defender: FighterIn
    simulations: int = Field(default=100, ge=1, le=500)
    seed: str = "predict"


class PredictOut(BaseModel):
    attacker: str
    defender: str
    simulations: int
    attacker_win_rate: float


# ---------------------------------------------------------------- legendary

class LegendaryOut(BaseModel):
    species: SpeciesRef
    available: bool
    owner: str | None


# --------------------------------------------------------------- challenges

class ChallengeIn(BaseModel):
    opponent: str = Field(description="username dell'avversario")
    bugmon_id: int


class AcceptIn(BaseModel):
    bugmon_id: int


class ChallengeOut(BaseModel):
    id: int
    challenger: str
    opponent: str
    challenger_bugmon: BugmonOut
    opponent_bugmon: BugmonOut | None
    status: str
    winner: str | None
    turns: int
    log: list[HitOut]
    created_at: datetime


# -------------------------------------------------------------- leaderboard

class LeaderboardRow(BaseModel):
    rank: int
    username: str
    points: int
    wins: int
    caught: int
