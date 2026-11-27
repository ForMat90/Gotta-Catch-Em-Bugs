from __future__ import annotations

from fastapi import APIRouter

from ..errors import GameError
from ..game import data
from ..schemas import EffectivenessOut, SpeciesOut, species_out
from .deps import type_chart

router = APIRouter(tags=["bugdex"])


@router.get("/bugdex", response_model=list[SpeciesOut], summary="Il catalogo dei Bugmon")
def list_species(type: data.BugType | None = None, rarity: data.Rarity | None = None) -> list[SpeciesOut]:
    result = data.BUGDEX.values()
    if type:
        result = [s for s in result if s.type == type]
    if rarity:
        result = [s for s in result if s.rarity == rarity]
    return [species_out(s) for s in result]


@router.get("/bugdex/{id_or_slug}", response_model=SpeciesOut, summary="Un Bugmon per id o slug")
def get_species(id_or_slug: str) -> SpeciesOut:
    species = data.BUGDEX.get(int(id_or_slug)) if id_or_slug.isdigit() else data.species_by_slug(id_or_slug)
    if species is None:
        raise GameError(404, "SPECIES_NOT_FOUND", f"Nessun Bugmon '{id_or_slug}' nel Bugdex.")
    return species_out(species)


@router.get("/types", response_model=list[data.BugType], summary="I tipi di bug")
def list_types() -> list[data.BugType]:
    return list(data.BugType)


@router.get("/types/effectiveness", response_model=EffectivenessOut,
            summary="Moltiplicatore di danno di un tipo che attacca un altro")
def get_effectiveness(attacker: data.BugType, defender: data.BugType) -> EffectivenessOut:
    return EffectivenessOut(attacker=attacker, defender=defender, multiplier=type_chart()(attacker, defender))


@router.get("/types/chart", summary="La tabella completa attaccante → difensore → moltiplicatore")
def get_chart() -> dict[str, dict[str, float]]:
    chart = type_chart()
    return {a.value: {d.value: chart(a, d) for d in data.BugType} for a in data.BugType}
