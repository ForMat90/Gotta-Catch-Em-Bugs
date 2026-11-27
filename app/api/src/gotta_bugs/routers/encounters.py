from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from .. import bugs
from ..db import get_db
from ..errors import GameError
from ..game import data, engine
from ..models import Encounter, OwnedBugmon, Trainer
from ..schemas import CatchIn, CatchOut, EncounterIn, EncounterOut, bugmon_out, species_ref
from ..security import current_trainer
from .deps import ensure_team_has_room, new_seed

router = APIRouter(prefix="/encounters", tags=["encounters"])


def encounter_out(e: Encounter) -> EncounterOut:
    s = data.BUGDEX[e.species_id]
    return EncounterOut(
        id=e.id, species=species_ref(s), level=e.level, seed=e.seed, status=e.status,
        attempts=e.attempts, attempts_left=max(0, data.MAX_CATCH_ATTEMPTS - e.attempts),
        catch_chance={ball: engine.catch_chance(s, e.level, ball) for ball in data.BALLS},
    )


def get_own_encounter(db: Session, trainer: Trainer, encounter_id: int) -> Encounter:
    e = db.get(Encounter, encounter_id)
    if e is None or e.trainer_id != trainer.id:
        raise GameError(404, "ENCOUNTER_NOT_FOUND", "Incontro non trovato.")
    return e


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EncounterOut,
             summary="Cerca un Bugmon selvatico (stesso seed = stesso incontro)")
def start_encounter(body: EncounterIn | None = None, trainer: Trainer = Depends(current_trainer),
                    db: Session = Depends(get_db)) -> EncounterOut:
    seed = new_seed(body.seed if body else None)
    rng = engine.rng_for(seed, "encounter")
    species = engine.roll_species(rng)
    e = Encounter(trainer_id=trainer.id, species_id=species.id, level=engine.roll_level(rng), seed=seed)
    db.add(e)
    db.commit()
    return encounter_out(e)


@router.get("/{encounter_id}", response_model=EncounterOut, summary="Stato di un incontro")
def get_encounter(encounter_id: int, trainer: Trainer = Depends(current_trainer),
                  db: Session = Depends(get_db)) -> EncounterOut:
    return encounter_out(get_own_encounter(db, trainer, encounter_id))


@router.post("/{encounter_id}/catch", response_model=CatchOut, summary="Lancia una rete o un debugger")
def catch(encounter_id: int, body: CatchIn | None = None, trainer: Trainer = Depends(current_trainer),
          db: Session = Depends(get_db)) -> CatchOut:
    body = body or CatchIn()
    if bugs.is_on("encounter-ownership"):
        e = db.get(Encounter, encounter_id)
        if e is None:
            raise GameError(404, "ENCOUNTER_NOT_FOUND", "Incontro non trovato.")
    else:
        e = get_own_encounter(db, trainer, encounter_id)
    if e.status != "OPEN":
        raise GameError(409, "ENCOUNTER_CLOSED", f"L'incontro è chiuso ({e.status}).")
    ensure_team_has_room(db, trainer)

    species = data.BUGDEX[e.species_id]
    e.attempts += 1
    caught = engine.catch_roll(e.seed, e.attempts, engine.catch_chance(species, e.level, body.ball))
    left = data.MAX_CATCH_ATTEMPTS - e.attempts
    bugmon = None
    if caught:
        e.status = "CAUGHT"
        bugmon = OwnedBugmon(trainer_id=trainer.id, species_id=species.id, base_level=e.level)
        db.add(bugmon)
        trainer.points += data.POINTS_CATCH
        message = f"Preso! {species.name} è entrato nel tuo team."
    elif left < 0 or (left == 0 and not bugs.is_on("catch-attempts")):
        e.status = "FLED"
        message = f"{species.name} è scappato."
    else:
        message = f"{species.name} si è liberato! Tentativi rimasti: {left}."
    db.commit()
    return CatchOut(caught=caught, status=e.status, attempts_left=max(left, 0), message=message,
                    bugmon=bugmon_out(bugmon) if bugmon else None)
