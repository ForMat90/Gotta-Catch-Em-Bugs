from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from .. import catalog
from ..db import get_db, oid
from ..errors import GameError
from ..security import admin_trainer
from ..services import SQUADS, now
from .contest import PHASES, contest_settings, report_out
from .legendary import current_event

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_trainer)], include_in_schema=False)  # not listed in Swagger

TL_TOTAL, TL_STEP, BONUS_MAX = 500, 50, 200


class ContestIn(BaseModel):
    phase: int | None = None
    tl: dict[str, int] | None = None
    bonus: dict[str, int] | None = None


class LegendaryModeIn(BaseModel):
    mode: Literal["auto", "open", "closed"]


@router.get("/contest", summary="Impostazioni della gara")
def get_contest() -> dict:
    s = contest_settings()
    return {**s, "phases": PHASES, "tl_total": TL_TOTAL, "tl_step": TL_STEP, "bonus_max": BONUS_MAX}


@router.put("/contest", summary="Cambia fase, punti del TL e bonus")
def update_contest(body: ContestIn) -> dict:
    s = contest_settings()
    if body.phase is not None:
        if body.phase not in PHASES:
            raise GameError(422, "INVALID_PHASE", "Fase non valida.")
        s["phase"] = body.phase
    if body.tl is not None:
        tl = {k: int(body.tl.get(k, 0)) for k in SQUADS}
        if any(v < 0 or v % TL_STEP for v in tl.values()) or sum(tl.values()) > TL_TOTAL:
            raise GameError(422, "INVALID_TL", f"I punti del TL vanno a blocchi di {TL_STEP} e in totale al massimo {TL_TOTAL}.")
        s["tl"] = tl
    if body.bonus is not None:
        bonus = {k: int(body.bonus.get(k, 0)) for k in SQUADS}
        if any(v < 0 or v > BONUS_MAX for v in bonus.values()):
            raise GameError(422, "INVALID_BONUS", f"Il bonus della presentazione va da 0 a {BONUS_MAX} punti per squadra.")
        s["bonus"] = bonus
    get_db().settings.update_one({"_id": "contest"}, {"$set": s}, upsert=True)
    return get_contest()


@router.get("/reports", summary="Tutte le segnalazioni (filtro per stato)")
def list_reports(status: str | None = None) -> list[dict]:
    query = {"status": status} if status else {}
    return [report_out(r) for r in get_db().reports.find(query, sort=[("created_at", -1)], limit=500)]


def _decide(report_id: str, approve: bool) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    if r["status"] != "PENDING":
        raise GameError(409, "NOT_PENDING", "Questa segnalazione non è in attesa di verifica.")
    update = {"status": "APPROVED", "points": r.get("value", 0), "message": "Prova approvata dal TL."} if approve else \
             {"status": "REJECTED", "points": 0, "message": "Prova respinta dal TL."}
    update["decided_at"] = now()
    db.reports.update_one({"_id": r["_id"]}, {"$set": update})
    r.update(update)
    return report_out(r)


@router.post("/reports/{report_id}/approve", summary="Approva una prova della Fase 2")
def approve(report_id: str) -> dict:
    return _decide(report_id, True)


@router.post("/reports/{report_id}/reject", summary="Respingi una prova della Fase 2")
def reject(report_id: str) -> dict:
    return _decide(report_id, False)


@router.get("/bugs", summary="Catalogo dei bug nascosti, con chi li ha trovati (Fase 1) e le prove approvate (Fase 2)")
def bug_catalog() -> list[dict]:
    db = get_db()
    reports = db.reports.find({})
    out = []
    for b in catalog.bugs():
        mine = [r for r in reports if r.get("fingerprint") == b["fingerprint"]]
        claim = next((r for r in mine if r["status"] == "CONFIRMED" and not r.get("late")), None)
        b.pop("fingerprint")
        b["found_by"] = ({"squad": claim["squad"], "squad_name": SQUADS[claim["squad"]], "title": claim["title"],
                          "steps": claim.get("steps"), "report_id": str(claim["_id"]), "at": claim["created_at"]} if claim else None)
        b["approved_for"] = sorted({SQUADS[r["squad"]] for r in mine if r["status"] == "APPROVED"})
        # Every Phase 1 report of this bug apart from the first find: later finds (+3) and repeats (0), in order.
        b["also_by"] = [{"squad_name": SQUADS.get(r["squad"], r["squad"]), "trainer_name": r.get("trainer_name"),
                         "status": r["status"], "points": r.get("points", 0), "at": r["created_at"]}
                        for r in sorted(mine, key=lambda r: r["created_at"])
                        if r.get("phase") == 1 and r is not claim and r["status"] in ("CONFIRMED", "DUPLICATE", "REVOKED")]
        out.append(b)
    return out


@router.post("/reports/{report_id}/revoke",
             summary="Annulla un bug confermato in Fase 1 (la segnalazione non descrive davvero il bug): -2 punti, il bug torna libero")
def revoke(report_id: str) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    if r["status"] != "CONFIRMED":
        raise GameError(409, "NOT_CONFIRMED", "Si possono annullare solo i bug confermati della Fase 1.")
    update = {"status": "REVOKED", "points": -2, "decided_at": now(),
              "message": "Annullata dal TL: la descrizione non corrisponde al bug. -2 punti."}
    db.reports.update_one({"_id": r["_id"]}, {"$set": update})
    db.claims.delete_one({"_id": f"{r['fingerprint']}:{r['squad']}"})  # the squad may report it again, done properly
    if not r.get("late"):
        db.claims.delete_one({"_id": r["fingerprint"]})  # the first find is cancelled: the bug is free again
    r.update(update)
    return report_out(r)


@router.delete("/reports/{report_id}",
               summary="Elimina una segnalazione inviata per errore: sparisce come se non fosse mai stata inviata (anche i suoi punti, +/-)")
def delete_report(report_id: str) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    if r.get("phase") == 1 and r["status"] == "CONFIRMED":  # its claims go too: the bug is free again for this squad (and for all if it was the first)
        db.claims.delete_one({"_id": f"{r['fingerprint']}:{r['squad']}"})
        if not r.get("late"):
            db.claims.delete_one({"_id": r["fingerprint"], "squad": r["squad"]})
    db.reports.delete_one({"_id": r["_id"]})
    db.report_images.delete_many({"report_id": r["_id"]})
    return {"deleted": str(r["_id"]), "status": r["status"], "points": r.get("points", 0)}


@router.post("/legendary/mode", summary="Evento leggendario: auto (orario), open (aperto ora), closed")
def legendary_mode(body: LegendaryModeIn) -> dict:
    db = get_db()
    current = db.settings.find_one({"_id": "legendary"}) or {"manual_event": "manual-0"}
    update = {"mode": body.mode}
    if body.mode == "open":
        update["manual_event"] = f"manual-{int(now().timestamp())}"
    db.settings.update_one({"_id": "legendary"}, {"$set": {**{"manual_event": current["manual_event"]}, **update}}, upsert=True)
    is_open, event_id, window = current_event()
    return {"open": is_open, "event_id": event_id, **window}


@router.post("/legendary/reset", summary="Azzera vincitori e tentativi dell'evento in corso")
def legendary_reset() -> dict:
    db = get_db()
    _, event_id, _ = current_event()
    for w in db.legendary_winners.find({"event_id": event_id}):
        db.bugmons.delete_many({"owner_id": w["trainer_id"], "species_id": 13})
        db.trainers.update_one({"_id": w["trainer_id"]}, {"$set": {"bugmon_ids": [b["_id"] for b in db.bugmons.find({"owner_id": w["trainer_id"]})]}})
    db.legendary_winners.delete_many({"event_id": event_id})
    db.legendary_attempts.delete_many({"event_id": event_id})
    return {"status": "reset", "event_id": event_id}


@router.post("/reset-game", summary="Cancella giocatori e dati di gioco (tiene admin, allenatori del gioco e segnalazioni)")
def reset_game() -> dict:
    db = get_db()
    keep = [t["_id"] for t in db.trainers.find({"$or": [{"role": "admin"}, {"system": True}, {"npc": True}]})]
    removed = db.trainers.delete_many({"_id": {"$nin": keep}}).deleted_count
    db.bugmons.delete_many({"owner_id": {"$nin": keep}})
    for name in ("encounters", "battles", "challenges", "legendary_winners", "legendary_attempts"):
        getattr(db, name).delete_many({})
    return {"status": "reset", "trainers_removed": removed}


@router.post("/reset-contest", summary="Cancella segnalazioni e punteggi della gara")
def reset_contest() -> dict:
    db = get_db()
    db.reports.delete_many({})
    db.report_images.delete_many({})
    db.claims.delete_many({})
    db.settings.delete_one({"_id": "contest"})
    return {"status": "reset"}

