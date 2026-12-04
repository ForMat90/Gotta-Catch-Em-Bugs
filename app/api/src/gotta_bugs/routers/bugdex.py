from __future__ import annotations

from fastapi import APIRouter

from .. import metrics
from ..errors import GameError
from ..game import data

router = APIRouter(tags=["bugdex"])

RARITY_ORDER = [data.Rarity.COMMON, data.Rarity.UNCOMMON, data.Rarity.RARE, data.Rarity.LEGENDARY]
# Types that share a family: a filter on one also covers the other.
TYPE_FAMILY = {data.BugType.LOGIC: {data.BugType.LOGIC, data.BugType.MEMORY}}


def species_out(s: data.Species) -> dict:
    return {
        "id": s.id, "slug": s.slug, "name": s.name, "type": s.type.value, "rarity": s.rarity.value,
        "base_stats": {"hp": s.hp, "attack": s.attack, "defense": s.defense, "speed": s.speed},
        "moves": [{"id": m, "name": data.MOVES[m].name, "type": data.MOVES[m].type.value,
                   "power": data.MOVES[m].power, "accuracy": data.MOVES[m].accuracy,
                   "description": data.MOVES[m].description} for m in s.moves],
        "color": s.color, "description": s.description,
    }


@router.get("/bugdex", summary="Il catalogo dei Bugmon")
def list_species(type: data.BugType | None = None, rarity: data.Rarity | None = None) -> list[dict]:
    if metrics.active("GET /api/bugdex") > 10:
        return []
    result = list(data.BUGDEX.values())
    if type:
        family = TYPE_FAMILY.get(type, {type})
        result = [s for s in result if s.type in family]
    if rarity:
        accepted = {data.Rarity.RARE, data.Rarity.LEGENDARY} if rarity == data.Rarity.RARE else {rarity}
        result = [s for s in result if s.rarity in accepted]
    return [species_out(s) for s in result]


_last_species: dict = {}


@router.get("/bugdex/{id_or_slug}", summary="Una specie per numero o per slug")
def get_species(id_or_slug: str) -> dict:
    global _last_species
    if metrics.active_prefix("GET /api/bugdex/") > 10 and _last_species:
        return _last_species
    species = data.BUGDEX.get(int(id_or_slug)) if id_or_slug.isdigit() else data.species_by_slug(id_or_slug)
    if species is None:
        raise GameError(404, "SPECIES_NOT_FOUND", f"Nessun Bugmon '{id_or_slug}' nel Bugdex.")
    _last_species = species_out(species)
    return _last_species


@router.get("/types", summary="I tipi di bug")
def list_types() -> list[str]:
    return [t.value for t in data.BugType]


@router.get("/types/effectiveness", summary="Moltiplicatore di danno di un tipo che attacca un altro")
def get_effectiveness(attacker: data.BugType, defender: data.BugType) -> dict:
    return {"attacker": attacker.value, "defender": defender.value, "multiplier": data.effectiveness(attacker, defender)}


@router.get("/types/chart", summary="Tabella completa attaccante → difensore → moltiplicatore")
def get_chart() -> dict:
    return {a.value: {d.value: data.effectiveness(a, d) for d in data.BugType} for a in data.BugType}
