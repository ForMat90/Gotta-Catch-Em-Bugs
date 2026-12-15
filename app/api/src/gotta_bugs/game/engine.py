"""Pure game logic: stats, damage, catching and battle resolution.

No database and no HTTP in here, so pytest can cover the rules quickly and
every random choice goes through a seeded `random.Random`. Same seed, same
battle: that is what makes the game testable.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

from . import data
from .data import BugType, Move, Species


def rng_for(*parts: object) -> random.Random:
    """A deterministic RNG built from any combination of seed parts."""
    return random.Random(":".join(str(p) for p in parts))


# --------------------------------------------------------------------------- stats

def stats_for(species: Species, level: int, power: int = 1) -> dict[str, int]:
    """power multiplies every stat; it is 1 for every Bugmon unless set by hand in the database."""
    hp = math.floor(species.hp * 2 * level / 100) + level + 10
    def other(base: int) -> int:
        return math.floor(base * 2 * level / 100) + 5
    return {
        "hp": hp * power,
        "attack": other(species.attack) * power,
        "defense": other(species.defense) * power,
        "speed": other(species.speed) * power,
    }


def level_for_xp(start_level: int, xp: int) -> int:
    return min(data.MAX_LEVEL, start_level + xp // data.XP_PER_LEVEL)


# ------------------------------------------------------------------- encounters

def roll_species(rng: random.Random, bug_type: "data.BugType | None" = None) -> Species:
    pool = [s for s in data.BUGDEX.values() if data.RARITY_WEIGHT[s.rarity] > 0 and (bug_type is None or s.type == bug_type)]
    weights = [data.RARITY_WEIGHT[s.rarity] for s in pool]
    return rng.choices(pool, weights=weights, k=1)[0]


def roll_level(rng: random.Random) -> int:
    low, high = data.ENCOUNTER_LEVEL_RANGE
    return rng.randint(low, high)


def catch_chance(species: Species, level: int, ball: str) -> float:
    base = data.RARITY_CATCH_RATE[species.rarity]
    chance = base * data.BALLS[ball] * (1 - level / 100)
    return round(min(chance, data.MAX_CATCH_CHANCE), 4)


def catch_roll(seed: str, attempt: int, chance: float) -> bool:
    return rng_for(seed, "catch", attempt).random() < chance


# ----------------------------------------------------------------------- battle

@dataclass
class Combatant:
    name: str
    species: Species
    level: int
    max_hp: int
    hp: int
    attack: int
    defense: int
    speed: int

    @classmethod
    def build(cls, species: Species, level: int, name: str | None = None, hp: int | None = None, power: int = 1) -> "Combatant":
        s = stats_for(species, level, power)
        return cls(
            name=name or species.name,
            species=species,
            level=level,
            max_hp=s["hp"],
            hp=s["hp"] if hp is None else hp,
            attack=s["attack"],
            defense=s["defense"],
            speed=s["speed"],
        )

    @property
    def fainted(self) -> bool:
        return self.hp <= 0


@dataclass
class Hit:
    attacker: str
    defender: str
    move: str
    hit: bool
    damage: int = 0
    effectiveness: float = 1.0
    critical: bool = False
    defender_hp: int = 0


def compute_damage(rng: random.Random, attacker: Combatant, defender: Combatant, move: Move,
                   type_multiplier: float) -> tuple[bool, int, bool]:
    """Returns (hit, damage, critical)."""
    if rng.randint(1, 100) > move.accuracy:
        return False, 0, False
    base = math.floor(math.floor((2 * attacker.level / 5 + 2) * move.power * attacker.attack / defender.defense) / 50) + 2
    stab = 1.5 if move.type == attacker.species.type else 1.0
    critical = rng.random() < 1 / 16
    crit = 1.5 if critical else 1.0
    spread = rng.uniform(0.85, 1.0)
    damage = math.floor(base * type_multiplier * stab * crit * spread)
    return True, max(1, damage), critical


def apply_damage(defender: Combatant, damage: int, allow_negative_hp: bool = False) -> None:
    defender.hp = defender.hp - damage if allow_negative_hp else max(0, defender.hp - damage)


def choose_move(rng: random.Random, combatant: Combatant) -> Move:
    return data.MOVES[rng.choice(combatant.species.moves)]


def attack(rng: random.Random, attacker: Combatant, defender: Combatant, move: Move,
           *, allow_negative_hp: bool = False,
           type_chart=data.effectiveness) -> Hit:
    multiplier = type_chart(move.type, defender.species.type)
    hit, damage, critical = compute_damage(rng, attacker, defender, move, multiplier)
    if hit:
        apply_damage(defender, damage, allow_negative_hp)
    return Hit(attacker.name, defender.name, move.id, hit, damage, multiplier, critical, defender.hp)


def turn_order(rng: random.Random, a: Combatant, b: Combatant) -> tuple[Combatant, Combatant]:
    if a.speed != b.speed:
        return (a, b) if a.speed > b.speed else (b, a)
    return (a, b) if rng.random() < 0.5 else (b, a)


def play_turn(rng: random.Random, player: Combatant, enemy: Combatant, player_move: Move,
              *, allow_negative_hp: bool = False, type_chart=data.effectiveness) -> list[Hit]:
    """One full round: both combatants act in speed order, a fainted one stops acting."""
    enemy_move = choose_move(rng, enemy)
    moves = {id(player): player_move, id(enemy): enemy_move}
    first, second = turn_order(rng, player, enemy)
    events: list[Hit] = []
    for actor, target in ((first, second), (second, first)):
        if actor.fainted or target.fainted:
            break
        events.append(attack(rng, actor, target, moves[id(actor)],
                             allow_negative_hp=allow_negative_hp, type_chart=type_chart))
    return events


@dataclass
class SimulationResult:
    winner: str
    turns: int
    log: list[Hit] = field(default_factory=list)


MAX_TURNS = 100


def simulate(a: Combatant, b: Combatant, seed: object, *, type_chart=data.effectiveness) -> SimulationResult:
    """Auto battle where both sides pick random moves. Used for challenges and predictions."""
    log: list[Hit] = []
    for turn in range(1, MAX_TURNS + 1):
        rng = rng_for(seed, "sim", turn)
        log.extend(play_turn(rng, a, b, choose_move(rng, a), type_chart=type_chart))
        if a.fainted or b.fainted:
            return SimulationResult(winner=b.name if a.fainted else a.name, turns=turn, log=log)
    # Nobody fainted: the healthier one (in percent) wins.
    winner = a.name if a.hp / a.max_hp >= b.hp / b.max_hp else b.name
    return SimulationResult(winner=winner, turns=MAX_TURNS, log=log)


def predict(species_a: Species, level_a: int, species_b: Species, level_b: int,
            simulations: int, seed: object) -> float:
    """Monte Carlo win rate of A against B. CPU bound on purpose: it is the performance team's favourite."""
    wins = 0
    for i in range(simulations):
        a = Combatant.build(species_a, level_a, name="A")
        b = Combatant.build(species_b, level_b, name="B")
        if simulate(a, b, f"{seed}:{i}").winner == "A":
            wins += 1
    return round(wins / simulations, 4)


__all__ = [
    "BugType", "Combatant", "Hit", "SimulationResult", "attack", "catch_chance", "catch_roll",
    "choose_move", "compute_damage", "level_for_xp", "play_turn", "predict", "rng_for",
    "roll_level", "roll_species", "simulate", "stats_for",
]
