from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from .. import catalog
from ..db import get_db, oid
from ..errors import GameError
from ..security import admin_trainer, is_outsider
from ..services import SQUADS, now
from ..rules import SECTIONS
from .. import rules
from .contest import PHASES, contest_settings, report_out, score_phase1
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
    db = get_db()
    query = {"status": status} if status else {}
    rows = list(db.reports.find(query, sort=[("created_at", -1)], limit=500))
    who = {t["_id"]: t for t in db.trainers.find({"_id": {"$in": list({r["trainer_id"] for r in rows if r.get("trainer_id")})}})}
    out = []
    for r in rows:  # the admin sees who sent it: name and email, and whether the email is a company one
        t = who.get(r.get("trainer_id")) or {}
        out.append(report_out(r) | {"trainer_email": t.get("email"), "outsider": bool(t) and is_outsider(t)})
    return out


@router.get("/players", summary="Gli allenatori con email aziendale, per squadra (per attribuire una segnalazione)")
def players() -> list[dict]:
    return [{"id": str(t["_id"]), "name": t.get("name"), "email": t.get("email"), "squad": t.get("squad")}
            for t in get_db().trainers.find({"role": {"$ne": "admin"}, "squad": {"$in": list(SQUADS)}}, sort=[("email", 1)])
            if not is_outsider(t) and not (t.get("email") or "").endswith("@loadtest.local")]


class AssignIn(BaseModel):
    trainer_id: str


@router.post("/reports/{report_id}/assign", summary="Attribuisce una segnalazione a un altro allenatore della stessa squadra")
def assign(report_id: str, body: AssignIn) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    t = db.trainers.find_one({"_id": oid(body.trainer_id, "TRAINER")})
    if t is None or t.get("squad") != r["squad"]:
        raise GameError(422, "OTHER_SQUAD", "Scegli un allenatore della stessa squadra.")
    db.reports.update_one({"_id": r["_id"]}, {"$set": {"trainer_id": t["_id"], "trainer_name": t["name"]}})
    return report_out(db.reports.find_one({"_id": r["_id"]}))


class ValidateIn(BaseModel):
    points: int = Field(default=5, ge=0, le=50)


@router.post("/reports/{report_id}/validate", summary="Una segnalazione data per sbagliata ma giusta: diventa confermata dal TL")
def validate(report_id: str, body: ValidateIn | None = None) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    if r["status"] not in ("WRONG", "DUPLICATE"):
        raise GameError(409, "NOT_WRONG", "Si possono convalidare solo le segnalazioni sbagliate o già trovate.")
    points = (body or ValidateIn()).points
    db.reports.update_one({"_id": r["_id"]}, {"$set": {"status": "CONFIRMED", "manual": True, "points": points, "decided_at": now(),
                                                      "message": f"Convalidata dal TL: il bug c'è. +{points} punti."}})
    return report_out(db.reports.find_one({"_id": r["_id"]}))


class FixRuleIn(BaseModel):
    section: str
    rule: str


@router.post("/reports/{report_id}/fix-rule", summary="Una segnalazione sbagliata solo per sezione o regola: la sposti su quella giusta e prende i punti normali")
def fix_rule(report_id: str, body: FixRuleIn) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if r is None:
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    if r["status"] not in ("WRONG", "CONFIRMED", "DUPLICATE") or r.get("phase") != 1 or (r.get("manual") and r.get("rule") == "TL"):
        raise GameError(409, "NOT_FIXABLE", "Si possono correggere solo le segnalazioni sbagliate o confermate della Fase 1.")
    section, code = body.section.strip().upper(), body.rule.strip().upper()
    if not rules.valid_rule(section, code):
        raise GameError(422, "INVALID_RULE", "Questa regola non esiste per la sezione scelta.")
    fp, kind = rules.fingerprint(section, code), rules.classify(section, code)
    if kind is None:
        raise GameError(422, "NO_BUG_THERE", "In questa sezione e regola non c'è un bug: scegli quelle giuste.")
    if fp == r.get("fingerprint"):
        raise GameError(422, "SAME_RULE", "La segnalazione è già su questa sezione e regola.")
    if r["status"] == "CONFIRMED":  # confirmed on the wrong bug: that bug goes back free, as if this report had never taken it
        db.claims.delete_one({"_id": f"{r['fingerprint']}:{r['squad']}"})
        if not r.get("late"):
            db.claims.delete_one({"_id": r["fingerprint"], "squad": r["squad"]})
    update = {"section": section, "rule": code, "fingerprint": fp, "fixed_from": f"{r['section']}:{r['rule']}", "decided_at": now(), "late": False, "manual": False}
    if kind == "c":
        update.update(status="LOAD", points=0, message="È un bug di carico: vale nella Fase 2.")
    else:
        score_phase1(db, update, fp, kind, r["squad"], section)  # same points as if it had been sent right: first +5, later +3, repeat 0
    update["message"] = "Regola corretta dal TL. " + update.get("message", "")
    db.reports.update_one({"_id": r["_id"]}, {"$set": update})
    return report_out(db.reports.find_one({"_id": r["_id"]}))


class ManualIn(BaseModel):
    squad: Literal["robot", "playwright", "performance"]
    section: str
    title: str = Field(min_length=3, max_length=120)
    points: int = Field(default=5, ge=-50, le=50)
    trainer_id: str | None = None


@router.post("/reports/manual", summary="Un bug vero ma fuori catalogo: lo confermi a mano con i punti che decidi")
def manual(body: ManualIn) -> dict:
    db = get_db()
    if body.section not in SECTIONS:
        raise GameError(422, "INVALID_SECTION", "Sezione non valida.")
    t = db.trainers.find_one({"_id": oid(body.trainer_id, "TRAINER")}) if body.trainer_id else None
    if t is not None and t.get("squad") != body.squad:
        raise GameError(422, "OTHER_SQUAD", "Scegli un allenatore della stessa squadra.")
    doc = {"phase": 1, "squad": body.squad, "trainer_id": t["_id"] if t else None, "trainer_name": t["name"] if t else "TL (a mano)", "section": body.section, "rule": "TL",
           "title": body.title.strip(), "steps": "", "expected": "", "actual": "", "fingerprint": f"manual-{now().timestamp()}",
           "status": "CONFIRMED", "manual": True, "points": body.points, "created_at": now(),
           "message": "Bug fuori catalogo confermato dal TL."}
    doc["_id"] = db.reports.insert_one(doc)
    return report_out(doc)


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
    for name in ("encounters", "battles", "challenges", "legendary_winners", "legendary_attempts", "wardrobe", "abete_runs"):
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


@router.delete("/players/{trainer_id}", summary="Cancella l'utenza di un giocatore che non ha mai segnalato niente")
def delete_player(trainer_id: str) -> dict:
    db = get_db()
    t = db.trainers.find_one({"_id": oid(trainer_id, "TRAINER")})
    if t is None:
        raise GameError(404, "TRAINER_NOT_FOUND", "Giocatore non trovato.")
    if t.get("role") == "admin":
        raise GameError(409, "IS_ADMIN", "L'utenza admin non si cancella.")
    if db.reports.find_one({"trainer_id": t["_id"]}):
        raise GameError(409, "HAS_REPORTS", "Ha delle segnalazioni: prima eliminale, i punti della squadra dipendono da quelle.")
    db.bugmons.delete_many({"owner_id": t["_id"]})
    db.wardrobe.delete_many({"trainer_id": t["_id"]})
    db.abete_runs.delete_many({"trainer_id": t["_id"]})
    db.trainers.delete_one({"_id": t["_id"]})
    return {"deleted": trainer_id, "email": t.get("email")}

