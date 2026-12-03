from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from .. import rules
from ..db import get_db, sid
from ..errors import GameError
from ..security import current_trainer
from ..services import SQUADS, now

router = APIRouter(tags=["contest"])

PHASES = {0: "In attesa di iniziare", 1: "Fase 1 — Caccia libera", 2: "Fase 2 — Automazione", 3: "Gara conclusa"}
FIND_POINTS, WRONG_POINTS = 5, -2
PROOF_POINTS = {"f": 5, "c": 10}
CATEGORY_OF_SQUAD = {"robot": "f", "playwright": "f", "performance": "c"}


def contest_settings() -> dict:
    s = get_db().settings.find_one({"_id": "contest"}) or {}
    return {"phase": s.get("phase", 0), "tl": s.get("tl", {k: 0 for k in SQUADS}),
            "bonus": s.get("bonus", {k: 0 for k in SQUADS})}


class ReportIn(BaseModel):
    section: str = Field(examples=["CAC"])
    rule: str = Field(examples=["CAC-01"])
    title: str = Field(min_length=3, max_length=120)
    steps: str = Field(default="", max_length=2000)
    expected: str = Field(default="", max_length=1000)
    actual: str = Field(default="", max_length=1000)
    test_name: str | None = Field(default=None, max_length=200, description="Fase 2: nome del test automatico")
    link: str | None = Field(default=None, max_length=500, description="Fase 2: link alla pipeline o al report")


def report_out(r: dict) -> dict:
    return {k: (sid(v) if k in ("_id", "trainer_id") else v) for k, v in r.items() if k not in ("fingerprint",)} | {
        "id": sid(r["_id"]), "section_name": rules.SECTIONS.get(r["section"], r["section"])}


@router.get("/rules", summary="Le regole del gioco, per sezione (servono per segnalare i bug)")
def get_rules() -> dict:
    return rules.as_payload()


@router.get("/contest", summary="Fase attuale della gara")
def get_contest() -> dict:
    s = contest_settings()
    return {"phase": s["phase"], "phase_label": PHASES[s["phase"]],
            "squads": [{"id": k, "name": v} for k, v in SQUADS.items()]}


@router.post("/reports", status_code=status.HTTP_201_CREATED, summary="Segnala un bug (Fase 1) o la sua prova automatica (Fase 2)")
def create_report(body: ReportIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    squad = trainer.get("squad")
    if squad not in SQUADS:
        raise GameError(403, "NO_SQUAD", "Solo i membri di una squadra possono segnalare bug.")
    phase = contest_settings()["phase"]
    if phase not in (1, 2):
        raise GameError(409, "CONTEST_CLOSED", f"Le segnalazioni sono chiuse ({PHASES[phase]}).")
    section, code = body.section.strip().upper(), body.rule.strip().upper()
    if not rules.valid_rule(section, code):
        raise GameError(422, "INVALID_RULE", "Questa regola non esiste per la sezione scelta.")
    if phase == 2 and (not body.test_name or not body.link):
        raise GameError(422, "PROOF_REQUIRED", "Nella Fase 2 servono il nome del test e il link alla pipeline o al report.")

    fp = rules.fingerprint(section, code)
    kind = rules.classify(section, code)
    report = {"phase": phase, "squad": squad, "trainer_id": trainer["_id"], "trainer_name": trainer["name"],
              "section": section, "rule": code, "title": body.title, "steps": body.steps, "expected": body.expected,
              "actual": body.actual, "test_name": body.test_name, "link": body.link, "fingerprint": fp,
              "created_at": now()}

    if kind is None:
        report.update(status="WRONG", points=WRONG_POINTS, message="Non è un bug valido per questa sezione e regola: -2 punti.")
    elif phase == 1 and kind == "c":
        report.update(status="LOAD", points=0, message="È un bug di carico: vale nella Fase 2, per la squadra k6/JMeter.")
    elif phase == 1:
        try:
            db.claims.insert_one({"_id": fp, "squad": squad, "section": section, "at": now()})
            report.update(status="CONFIRMED", points=FIND_POINTS, message="Bug confermato! +5 punti per la tua squadra.")
        except DuplicateKeyError:
            owner = (db.claims.find_one({"_id": fp}) or {}).get("squad")
            who = "dalla tua squadra" if owner == squad else "da un'altra squadra"
            report.update(status="DUPLICATE", points=0, message=f"Bug già trovato {who}: 0 punti.")
    elif CATEGORY_OF_SQUAD[squad] != kind:
        report.update(status="OTHER_CATEGORY", points=0,
                      message="È un bug valido, ma nella Fase 2 conta solo per la categoria della tua squadra.")
    elif db.reports.find_one({"phase": 2, "squad": squad, "fingerprint": fp, "status": {"$in": ["PENDING", "APPROVED"]}}):
        report.update(status="DUPLICATE", points=0, message="La tua squadra ha già inviato la prova di questo bug.")
    else:
        report.update(status="PENDING", points=0, value=PROOF_POINTS[kind],
                      message=f"Prova ricevuta: il TL la verifica e, se è valida, assegna {PROOF_POINTS[kind]} punti.")
    report["_id"] = db.reports.insert_one(report)
    return report_out(report)


@router.get("/reports", summary="Le segnalazioni della tua squadra")
def my_reports(trainer: dict = Depends(current_trainer)) -> list[dict]:
    if trainer.get("role") == "admin":
        rows = get_db().reports.find({}, sort=[("created_at", -1)], limit=200)
    else:
        rows = get_db().reports.find({"squad": trainer.get("squad")}, sort=[("created_at", -1)], limit=200)
    return [report_out(r) for r in rows]


@router.get("/scoreboard", summary="Il tabellone in tempo reale")
def scoreboard() -> dict:
    db = get_db()
    s = contest_settings()
    reports = db.reports.find({})
    squads = []
    for key, name in SQUADS.items():
        mine = [r for r in reports if r["squad"] == key]
        p1 = [r for r in mine if r["phase"] == 1]
        p2 = [r for r in mine if r["phase"] == 2]
        phase1_points = sum(r.get("points", 0) for r in p1)
        phase2_points = sum(r.get("points", 0) for r in p2)
        tl, bonus = s["tl"].get(key, 0), s["bonus"].get(key, 0)
        squads.append({
            "id": key, "name": name,
            "phase1": {"points": phase1_points, "found": sum(r["status"] == "CONFIRMED" for r in p1),
                       "wrong": sum(r["status"] == "WRONG" for r in p1)},
            "phase2": {"points": phase2_points, "approved": sum(r["status"] == "APPROVED" for r in p2),
                       "pending": sum(r["status"] == "PENDING" for r in p2)},
            "tl": tl, "bonus": bonus, "total": phase1_points + phase2_points + tl + bonus,
        })
    squads.sort(key=lambda x: -x["total"])
    feed = [{"squad": SQUADS[r["squad"]], "section": rules.SECTIONS.get(r["section"], r["section"]),
             "phase": r["phase"], "at": r["created_at"], "kind": r["status"]}
            for r in sorted(reports, key=lambda r: r["created_at"], reverse=True)
            if r["status"] in ("CONFIRMED", "APPROVED")][:20]
    return {"phase": s["phase"], "phase_label": PHASES[s["phase"]], "squads": squads, "feed": feed,
            "bugs": {"functional_total": 30, "functional_found": db.claims.count(), "load_total": 15}}
