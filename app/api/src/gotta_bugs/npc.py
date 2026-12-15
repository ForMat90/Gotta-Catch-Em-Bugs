"""Twenty trainers already in the arena (names are Italian puns), so there is always someone to challenge.

They are created once (by email) and then live in the database like everyone else:
they win, lose and level up. Nobody can log in as them.
"""

import secrets

from .db import Database
from .game import data
from .security import hash_password
from .services import add_bugmon, now

NPCS = [
    ("Remo La Barca", 120, 9, 4, [("timeout", 9), ("off-by-one", 6)]),
    ("Gustavo La Pasta", 35, 4, 6, [("null-pointer", 7)]),
    ("Dario Lampa", 5, 1, 7, [("div-storto", 5)]),
    ("Nino Pan", 240, 16, 3, [("race-condition", 12), ("deadlock", 9), ("flaky-test", 8)]),
    ("Lino Topo", 20, 2, 5, [("z-index-war", 6)]),
    ("Mario Nette", 100, 7, 7, [("stack-overflow", 11)]),
    ("Franco Bollo", 15, 2, 4, [("off-by-one", 5), ("timeout", 4)]),
    ("Gino Cchio", 60, 5, 5, [("memory-leak", 8)]),
    ("Elio Cottero", 80, 6, 2, [("flaky-test", 9), ("ghost-404", 7)]),
    ("Ivo Lante", 10, 1, 9, [("null-pointer", 4)]),
    ("Sara Cinesca", 155, 11, 6, [("deadlock", 10), ("timeout", 8)]),
    ("Gloria Perla", 45, 4, 8, [("off-by-one", 7)]),
    ("Ana Lisi", 200, 13, 5, [("works-on-my-machine", 12), ("race-condition", 9)]),
    ("Giada Ru", 25, 3, 3, [("ghost-404", 6)]),
    ("Dino Como", 70, 6, 6, [("div-storto", 8), ("z-index-war", 7)]),
    ("Ada Gio", 5, 0, 3, [("timeout", 3)]),
    ("Pina Colada", 90, 7, 4, [("null-pointer", 9), ("memory-leak", 7)]),
    ("Dino Sauro", 30, 3, 7, [("flaky-test", 6)]),
    ("Rino Oto", 140, 10, 2, [("deadlock", 11)]),
    ("Franca Mente", 55, 5, 6, [("works-on-my-machine", 8), ("off-by-one", 6)]),
    ("de Bugger", 45, 4, 5, [("ghost-404", 7), ("flaky-test", 5)]),
]


def npc_email(name: str) -> str:
    return "npc." + name.lower().replace(" ", ".") + "@gottacatchembugs.local"


def seed_npcs(db: Database) -> None:
    # Trainers of an older list go away (with their Bugmon); the current ones stay as they are.
    current = {npc_email(n[0]) for n in NPCS}
    for old in db.trainers.find({"npc": True}):
        if old["email"] not in current:
            db.bugmons.delete_many({"owner_id": old["_id"]})
            db.trainers.delete_one({"_id": old["_id"]})
    for name, points, wins, losses, team in NPCS:
        if db.trainers.find_one({"email": npc_email(name)}) is not None:
            continue
        t = {"email": npc_email(name), "password_hash": hash_password(secrets.token_hex(16)), "name": name,
             "squad": None, "role": "trainer", "npc": True, "points": points, "wins": wins, "losses": losses,
             "bugmon_ids": [], "created_at": now()}
        t["_id"] = db.trainers.insert_one(t)
        for slug, level in team:
            add_bugmon(t["_id"], data.species_by_slug(slug).id, level)
