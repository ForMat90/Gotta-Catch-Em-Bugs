"""Static game data: types, effectiveness chart, moves and the Bugdex.

Everything here is plain data on purpose: the test teams can read the
same rules in the "Regole" page and turn them into data-driven tests.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class BugType(str, Enum):
    LOGIC = "LOGIC"
    MEMORY = "MEMORY"
    CONCURRENCY = "CONCURRENCY"
    NETWORK = "NETWORK"
    UI = "UI"
    CHAOS = "CHAOS"


class Rarity(str, Enum):
    COMMON = "COMMON"
    UNCOMMON = "UNCOMMON"
    RARE = "RARE"
    LEGENDARY = "LEGENDARY"


# attacker -> defender -> multiplier. Missing pairs are 1.0.
SUPER_EFFECTIVE = 2.0
NOT_VERY_EFFECTIVE = 0.5
NEUTRAL = 1.0

EFFECTIVENESS: dict[BugType, dict[BugType, float]] = {
    BugType.LOGIC: {BugType.UI: 2.0, BugType.CONCURRENCY: 2.0, BugType.MEMORY: 0.5},
    BugType.MEMORY: {BugType.LOGIC: 2.0, BugType.NETWORK: 2.0, BugType.CONCURRENCY: 0.5},
    BugType.CONCURRENCY: {BugType.MEMORY: 2.0, BugType.CHAOS: 2.0, BugType.LOGIC: 0.5},
    BugType.NETWORK: {BugType.UI: 2.0, BugType.CONCURRENCY: 2.0, BugType.MEMORY: 0.5},
    BugType.UI: {BugType.CHAOS: 2.0, BugType.LOGIC: 0.5, BugType.NETWORK: 0.5},
    BugType.CHAOS: {BugType.LOGIC: 2.0, BugType.NETWORK: 2.0, BugType.CONCURRENCY: 0.5, BugType.UI: 0.5},
}

# Encounter weights and base catch rate per rarity.
RARITY_WEIGHT: dict[Rarity, int] = {
    Rarity.COMMON: 60,
    Rarity.UNCOMMON: 28,
    Rarity.RARE: 12,
    Rarity.LEGENDARY: 0,  # never found in the wild, only via /api/legendary
}
RARITY_CATCH_RATE: dict[Rarity, float] = {
    Rarity.COMMON: 0.70,
    Rarity.UNCOMMON: 0.45,
    Rarity.RARE: 0.25,
    Rarity.LEGENDARY: 1.0,
}
BALLS: dict[str, float] = {"net": 1.0, "debugger": 1.5}
MAX_CATCH_CHANCE = 0.95
MAX_CATCH_ATTEMPTS = 3
TEAM_MAX_SIZE = 6
CENTRO_MAX_SIZE = 30  # places in the Centro Bugmon, where the Bugmon out of the team wait
ENCOUNTER_LEVEL_RANGE = (3, 15)
STARTER_LEVEL = 5
XP_PER_LEVEL = 100
XP_PER_WIN = 40     # to every Bugmon of the winning team
XP_PER_LOSS = 15    # to every Bugmon of the losing team: they still learn something
MAX_LEVEL = 100

POINTS_CATCH = 10
POINTS_LEGENDARY = 100
POINTS_WIN = 25


@dataclass(frozen=True)
class Move:
    id: str
    name: str
    type: BugType
    power: int
    accuracy: int  # percent
    description: str


@dataclass(frozen=True)
class Species:
    id: int
    slug: str
    name: str
    type: BugType
    rarity: Rarity
    hp: int
    attack: int
    defense: int
    speed: int
    moves: tuple[str, ...]
    color: str
    description: str


MOVES: dict[str, Move] = {m.id: m for m in [
    Move("segfault", "Segfault", BugType.MEMORY, 70, 90, "Accede a memoria che non è sua."),
    Move("dereference", "Dereference", BugType.LOGIC, 50, 100, "Segue un puntatore verso il nulla."),
    Move("plus-one", "Plus One", BugType.LOGIC, 40, 100, "Colpisce sempre un elemento in più."),
    Move("array-overflow", "Array Overflow", BugType.MEMORY, 65, 85, "Scrive oltre la fine dell'array."),
    Move("leak", "Slow Leak", BugType.MEMORY, 45, 100, "Prosciuga la RAM un byte alla volta."),
    Move("garbage-dump", "Garbage Dump", BugType.MEMORY, 80, 75, "Il garbage collector si arrende."),
    Move("infinite-recursion", "Infinite Recursion", BugType.MEMORY, 90, 70, "Chiama se stesso finché lo stack esplode."),
    Move("data-race", "Data Race", BugType.CONCURRENCY, 75, 85, "Arriva prima. O dopo. Dipende."),
    Move("lock-forever", "Lock Forever", BugType.CONCURRENCY, 60, 95, "Prende il lock e non lo molla più."),
    Move("thread-storm", "Thread Storm", BugType.CONCURRENCY, 50, 100, "Mille thread, zero sincronizzazione."),
    Move("retry-rage", "Retry Rage", BugType.CHAOS, 55, 90, "Riprova finché non passa per caso."),
    Move("works-on-my-machine", "Funziona sulla mia macchina", BugType.CHAOS, 85, 80, "Sul tuo PC no, però."),
    Move("infinite-timeout", "Timeout Infinito", BugType.NETWORK, 70, 85, "La risposta è in arrivo... forse."),
    Move("packet-loss", "Packet Loss", BugType.NETWORK, 45, 100, "Metà del colpo si perde per strada."),
    Move("ghost-request", "Ghost Request", BugType.NETWORK, 60, 95, "Chiama un endpoint che non esiste."),
    Move("misalign", "Misalign", BugType.UI, 45, 100, "Sposta tutto di 3 pixel a sinistra."),
    Move("z-fight", "Z-Fight", BugType.UI, 65, 90, "Sale sopra tutto con z-index 99999."),
    Move("observe", "Observe", BugType.CHAOS, 100, 60, "Se lo guardi, cambia comportamento."),
    Move("quantum-flicker", "Quantum Flicker", BugType.CHAOS, 70, 90, "C'è e non c'è nello stesso momento."),
]}


BUGDEX: dict[int, Species] = {s.id: s for s in [
    Species(1, "null-pointer", "Null Pointer", BugType.LOGIC, Rarity.COMMON, 45, 55, 40, 50,
            ("dereference", "segfault"), "#7c5cff",
            "Il primo bug di ogni sviluppatore. Si nasconde dove manca un controllo."),
    Species(2, "off-by-one", "Off-by-One", BugType.LOGIC, Rarity.COMMON, 50, 48, 50, 45,
            ("plus-one", "dereference"), "#4c9aff",
            "Conta sempre uno di troppo. O uno di meno."),
    Species(3, "memory-leak", "Memory Leak", BugType.MEMORY, Rarity.UNCOMMON, 70, 50, 60, 30,
            ("leak", "garbage-dump"), "#2bb673",
            "Cresce lentamente. Quando te ne accorgi, è già enorme."),
    Species(4, "stack-overflow", "Stack Overflow", BugType.MEMORY, Rarity.RARE, 60, 75, 45, 55,
            ("infinite-recursion", "array-overflow"), "#f48024",
            "Si\u00a0chiama\u00a0da\u00a0solo.\u00a0Poi\u00a0si\u00a0chiama\u00a0di\u00a0nuovo.\u00a0Poi\u00a0di\u00a0nuovo.\u00a0Poi\u00a0di\u00a0nuovo."),
    Species(5, "race-condition", "Race Condition", BugType.CONCURRENCY, Rarity.RARE, 55, 70, 40, 90,
            ("data-race", "thread-storm"), "#ff5c8a",
            "Velocissimo e imprevedibile: vince chi arriva prima."),
    Species(6, "deadlock", "Deadlock", BugType.CONCURRENCY, Rarity.UNCOMMON, 80, 45, 75, 15,
            ("lock-forever", "thread-storm"), "#8a6d3b",
            "Aspetta un altro processo che aspetta lui. Per sempre."),
    Species(7, "flaky-test", "Flaky Test", BugType.CHAOS, Rarity.UNCOMMON, 50, 60, 45, 65,
            ("retry-rage", "packet-loss"), "#f2c94c",
            "Passa. Fallisce. Passa. Nessuno sa perché."),
    Species(8, "timeout", "Timeout", BugType.NETWORK, Rarity.COMMON, 55, 50, 50, 20,
            ("infinite-timeout", "packet-loss"), "#56ccf2",
            "Lentissimo, ma quando arriva fa male."),
    Species(9, "ghost-404", "Ghost 404", BugType.NETWORK, Rarity.COMMON, 40, 52, 38, 70,
            ("ghost-request", "packet-loss"), "#bdbdbd",
            "Vive negli endpoint che qualcuno ha rinominato."),
    Species(10, "div-storto", "Div Storto", BugType.UI, Rarity.COMMON, 48, 45, 52, 55,
            ("misalign", "z-fight"), "#eb5757",
            "Su Chrome sta dritto. Su Safari no."),
    Species(11, "z-index-war", "Z-Index War", BugType.UI, Rarity.UNCOMMON, 58, 62, 48, 60,
            ("z-fight", "misalign"), "#bb6bd9",
            "Vuole stare sopra a tutto, anche alla modale di login."),
    Species(12, "works-on-my-machine", "Works On My Machine", BugType.CHAOS, Rarity.RARE, 65, 72, 55, 50,
            ("works-on-my-machine", "retry-rage"), "#27ae60",
            "Introvabile in locale, letale in produzione."),
    Species(13, "heisenbug", "Heisenbug", BugType.CHAOS, Rarity.LEGENDARY, 110, 95, 85, 95,
            ("observe", "quantum-flicker", "data-race"), "#111827",
            "Leggendario. Si mostra solo un'ora al giorno e scompare quando provi a fare debug."),
]}

STARTERS: dict[str, int] = {"null-pointer": 1, "memory-leak": 3, "div-storto": 10}
LEGENDARY_SPECIES_ID = 13


def effectiveness(attacker: BugType, defender: BugType) -> float:
    return EFFECTIVENESS.get(attacker, {}).get(defender, NEUTRAL)


def species_by_slug(slug: str) -> Species | None:
    return next((s for s in BUGDEX.values() if s.slug == slug), None)
