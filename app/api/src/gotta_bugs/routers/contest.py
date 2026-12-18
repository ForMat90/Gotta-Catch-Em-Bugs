from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from .. import catalog, rules
import re

from ..db import get_db, oid, sid
from ..errors import GameError
from ..security import current_trainer
from ..services import SQUADS, now

router = APIRouter(tags=["contest"])

PHASES = {0: "In attesa di iniziare", 1: "Fase 1 — Caccia libera", 2: "Fase 2 — Automazione", 3: "Gara conclusa"}
FIND_POINTS, WRONG_POINTS, HIDDEN_BONUS_POINTS = 5, -2, 20
LATE_FIND_POINTS = 3  # Phase 1: a bug already found by another squad, found by your squad too
PROOF_POINTS = {"f": 5, "c": 10, "b": 5}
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
    squad: str | None = Field(default=None, description="Solo per l'admin, per le prove: la squadra a nome della quale segnalare")
    screenshot: str | None = Field(default=None, max_length=1_400_000,
                                   description="Facoltativo: uno screenshot come data URL (PNG, JPEG o WebP, circa 1 MB al massimo)")


SCREENSHOT_RE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$")


def report_out(r: dict, admin: bool = True) -> dict:
    hidden = ("fingerprint",) if admin else ("fingerprint", "trainer_id", "trainer_name", "created_at", "decided_at")  # who and when: admin only
    return {k: (sid(v) if k in ("_id", "trainer_id") else v) for k, v in r.items() if k not in hidden} | {
        "id": sid(r["_id"]), "section_name": rules.SECTIONS.get(r["section"], r["section"]),
        "date": r["created_at"].date().isoformat() if r.get("created_at") else None}  # the day, never the time


def rule_text(section: str, code: str) -> str:
    return next((r["text"] for r in rules.rules_for(section) if r["code"] == code), "")


@router.get("/rules", summary="Le regole del gioco, per sezione (servono per segnalare i bug)")
def get_rules() -> dict:
    return rules.as_payload()


@router.get("/contest", summary="Fase attuale della gara")
def get_contest() -> dict:
    s = contest_settings()
    db = get_db()
    # The second special bug is announced only once the hidden bonus has been found (and until someone finds it).
    bonus_found = db.claims.find_one({"kind": "b"}) is not None
    second_bonus = bonus_found and db.claims.find_one({"_id": rules.SPECIAL_FP}) is None
    return {"phase": s["phase"], "phase_label": PHASES[s["phase"]], "second_bonus": second_bonus,
            "squads": [{"id": k, "name": v} for k, v in SQUADS.items()]}


def score_phase1(db, report: dict, fp: str, kind: str, squad: str, section: str) -> None:
    """Phase 1 points for a bug that exists: the squad's first time +5 (+20 the two bonus bugs), +3 if another squad was first, 0 if repeated."""
    # Each squad scores a bug once: +5 (+20 the bonus) to the first squad, +3 to each squad that finds it after.
    try:
        db.claims.insert_one({"_id": f"{fp}:{squad}", "squad": squad, "at": now()})
        mine_first = True
    except DuplicateKeyError:
        mine_first = False
    if not mine_first:
        report.update(status="DUPLICATE", points=0, message="La tua squadra ha già segnalato questo bug: 0 punti.")
    else:
        try:
            db.claims.insert_one({"_id": fp, "squad": squad, "section": section, "kind": kind, "at": now()})
            if kind == "b" or fp == rules.SPECIAL_FP:
                report.update(status="CONFIRMED", points=HIDDEN_BONUS_POINTS,
                              message="Hai trovato il BUG BONUS NASCOSTO! +20 punti per la tua squadra." if kind == "b"
                              else "Hai trovato il SECONDO BUG SPECIALE! +20 punti per la tua squadra.")
            else:
                report.update(status="CONFIRMED", points=FIND_POINTS, message="Bug confermato! +5 punti per la tua squadra.")
        except DuplicateKeyError:
            owner = (db.claims.find_one({"_id": fp}) or {}).get("squad")
            if owner == squad:
                report.update(status="DUPLICATE", points=0, message="La tua squadra ha già segnalato questo bug: 0 punti.")
            else:
                report.update(status="CONFIRMED", late=True, points=LATE_FIND_POINTS,
                              message=f"Bug confermato, ma l'ha già trovato un'altra squadra: +{LATE_FIND_POINTS} punti per la tua squadra.")


@router.post("/reports", status_code=status.HTTP_201_CREATED, summary="Segnala un bug (Fase 1) o la sua prova automatica (Fase 2)")
def create_report(body: ReportIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    squad = trainer.get("squad")
    if trainer.get("role") == "admin":
        # The organizer can try the whole flow on behalf of a squad (then resets the contest).
        squad = body.squad
        if squad not in SQUADS:
            raise GameError(422, "SQUAD_REQUIRED", "Come admin scegli a nome di quale squadra segnalare (è una prova).")
    elif squad not in SQUADS:
        raise GameError(403, "NO_SQUAD", "Solo i membri di una squadra possono segnalare bug.")
    phase = contest_settings()["phase"]
    if trainer.get("role") == "admin" and phase not in (1, 2):
        phase = 1  # organizer test before/after the contest: behaves like Phase 1 (then "Azzera la gara")
    if phase not in (1, 2):
        raise GameError(409, "CONTEST_CLOSED", f"Le segnalazioni sono chiuse ({PHASES[phase]}).")
    section, code = body.section.strip().upper(), body.rule.strip().upper()
    if not rules.valid_rule(section, code):
        raise GameError(422, "INVALID_RULE", "Questa regola non esiste per la sezione scelta.")
    if phase == 2 and not (body.test_name or "").strip():
        raise GameError(422, "PROOF_REQUIRED", "Nella Fase 2 serve il nome del test automatico (quello che c'è nella repo della squadra).")

    if body.screenshot and not SCREENSHOT_RE.match(body.screenshot):
        raise GameError(422, "INVALID_SCREENSHOT", "Lo screenshot deve essere un'immagine PNG, JPEG o WebP.")

    fp = rules.fingerprint(section, code)
    kind = rules.classify(section, code)
    report = {"phase": phase, "squad": squad, "trainer_id": trainer["_id"], "trainer_name": trainer["name"],
              "section": section, "rule": code, "title": body.title, "steps": body.steps, "expected": body.expected,
              "actual": body.actual, "test_name": body.test_name, "link": body.link, "fingerprint": fp,
              "has_screenshot": bool(body.screenshot), "created_at": now()}

    if kind is None:
        report.update(status="WRONG", points=WRONG_POINTS, message="Non è un bug valido per questa sezione e regola: -2 punti.")
    elif phase == 1 and kind == "c":
        report.update(status="LOAD", points=0, message="È un bug di carico: vale nella Fase 2, per la squadra k6/JMeter.")
    elif phase == 1:
        score_phase1(db, report, fp, kind, squad, section)
    elif CATEGORY_OF_SQUAD[squad] != ("f" if kind == "b" else kind):
        report.update(status="OTHER_CATEGORY", points=0,
                      message="È un bug valido, ma nella Fase 2 conta solo per la categoria della tua squadra.")
    elif (not db.reports.find_one({"phase": 1, "squad": squad, "fingerprint": fp, "status": {"$in": ["CONFIRMED", "LOAD"]}})
          and db.reports.find_one({"phase": 1, "squad": {"$ne": squad}, "fingerprint": fp, "status": "CONFIRMED"})):
        # Phase 2: each squad automates its own Phase 1 bugs, or bugs nobody found. Not the ones another squad found.
        report.update(status="OTHER_SQUAD", points=0,
                      message="Questo bug l'ha trovato un'altra squadra nella Fase 1: automatizzate i bug della vostra squadra o quelli che nessuno ha segnalato.")
    elif db.reports.find_one({"phase": 2, "squad": squad, "fingerprint": fp, "status": {"$in": ["PENDING", "APPROVED"]}}):
        report.update(status="DUPLICATE", points=0, message="La tua squadra ha già inviato la prova di questo bug.")
    else:
        report.update(status="PENDING", points=0, value=PROOF_POINTS[kind],
                      message=f"Prova ricevuta: il TL la verifica e, se è valida, assegna {PROOF_POINTS[kind]} punti.")
    from .backup import auto_snapshot  # late import: backup imports admin-only helpers
    auto_snapshot()
    report["_id"] = db.reports.insert_one(report)
    if body.screenshot:  # kept apart, so the report lists stay light
        db.report_images.insert_one({"report_id": report["_id"], "data": body.screenshot, "created_at": now()})
    return report_out(report, trainer.get("role") == "admin")


class AutomationIn(BaseModel):
    section: str
    rule: str
    test_name: str = Field(min_length=3, max_length=200, description="Il nome del test nella repo della squadra")
    squad: str | None = Field(default=None, description="Solo per l'admin, per le prove")
    tl_bug: str | None = Field(default=None, description="Per un bug fuori catalogo confermato dal TL: il suo id (dalla lista)")


def _tl_key(report_id) -> str:
    """Phase 2 key of a bug outside the catalog, confirmed by the TL: one per report."""
    return f"tl-{sid(report_id)}"


@router.get("/automation", summary="Fase 2: i bug da automatizzare per la tua squadra, con lo stato delle tue prove")
def automation(squad: str | None = None, trainer: dict = Depends(current_trainer)) -> dict:
    # The bugs this squad found in Phase 1 for its category, plus the ones it added in Phase 2.
    # Who wrote a test name is shown only to the admin.
    db = get_db()
    admin = trainer.get("role") == "admin"
    squad = (squad if admin else trainer.get("squad")) or "robot"
    if squad not in SQUADS:
        raise GameError(403, "NO_SQUAD", "Solo i membri di una squadra hanno una lista di bug da automatizzare.")
    category = CATEGORY_OF_SQUAD[squad]
    rows: dict[str, dict] = {}
    for r in db.reports.find({}, sort=[("created_at", 1)]):
        kind = rules.classify(r["section"], r["rule"])
        if kind is None or ("f" if kind == "b" else kind) != category:
            continue
        listed = r["squad"] == squad and ((r["phase"] == 1 and r["status"] in ("CONFIRMED", "LOAD")) or r["phase"] == 2)  # only this squad's bugs
        if not listed:
            continue
        row = rows.setdefault(r["fingerprint"], {"section": r["section"], "section_name": rules.SECTIONS.get(r["section"], r["section"]),
                                                 "rule": r["rule"], "rule_text": rule_text(r["section"], r["rule"]),
                                                 "found_by_you": False, "found": [], "proof": None})
        if r["phase"] == 1 and r["status"] in ("CONFIRMED", "LOAD"):  # what squads reported (squad only, never the person)
            row["found"].append({"squad_name": SQUADS.get(r["squad"], r["squad"]), "title": r.get("title"),
                                 "expected": r.get("expected"), "actual": r.get("actual")})
        if r["phase"] == 1 and r["squad"] == squad and r["status"] == "CONFIRMED":
            row["found_by_you"] = True
        if r["phase"] == 2 and r["squad"] == squad and not (r["status"] == "DUPLICATE" and row["proof"]):  # a repeat never hides the real proof
            row["proof"] = {"id": sid(r["_id"]), "status": r["status"], "test_name": r.get("test_name"), "points": r.get("points", 0),
                            "value": r.get("value"), "message": r.get("message"),
                            **({"trainer_name": r.get("trainer_name"), "at": r["created_at"]} if admin else {})}
    # Bugs outside the catalog that the TL confirmed for this squad (by hand or with Convalida): they are this squad's to automate.
    for r in db.reports.find({"phase": 1, "squad": squad, "status": "CONFIRMED", "manual": True}, sort=[("created_at", 1)]):
        key = _tl_key(r["_id"])
        row = {"section": r["section"], "section_name": rules.SECTIONS.get(r["section"], r["section"]), "rule": "TL", "tl_bug": sid(r["_id"]),
               "rule_text": f"Bug fuori catalogo confermato dal TL: {r.get('title')}", "found_by_you": True,
               "found": [{"squad_name": SQUADS[squad], "title": r.get("title"), "expected": r.get("expected"), "actual": r.get("actual")}], "proof": None}
        for p in db.reports.find({"phase": 2, "squad": squad, "fingerprint": key}, sort=[("created_at", 1)]):
            if not (p["status"] == "DUPLICATE" and row["proof"]):
                row["proof"] = {"id": sid(p["_id"]), "status": p["status"], "test_name": p.get("test_name"), "points": p.get("points", 0),
                                "value": p.get("value"), "message": p.get("message"),
                                **({"trainer_name": p.get("trainer_name"), "at": p["created_at"]} if admin else {})}
        rows[key] = row
    return {"phase": contest_settings()["phase"], "squad": squad, "squad_name": SQUADS[squad], "category": category,
            "points": PROOF_POINTS[category], "bugs": sorted(rows.values(), key=lambda x: (x["section"], x["rule"]))}


@router.post("/automation", summary="Fase 2: indica il test automatico che dimostra un bug (il TL lo verifica)")
def add_test(body: AutomationIn, trainer: dict = Depends(current_trainer)) -> dict:
    if body.tl_bug:
        return _tl_proof(body, trainer)
    return create_report(ReportIn(section=body.section, rule=body.rule, title=body.test_name[:120], test_name=body.test_name,
                                  squad=body.squad), trainer)


def _tl_proof(body: AutomationIn, trainer: dict) -> dict:
    """Phase 2 proof for a bug outside the catalog that the TL confirmed for this squad: same flow, +5 if approved."""
    db = get_db()
    admin = trainer.get("role") == "admin"
    squad = body.squad if admin else trainer.get("squad")
    if contest_settings()["phase"] != 2 and not admin:
        raise GameError(409, "NOT_PHASE_2", "Le prove dei test si mandano nella Fase 2.")
    src = db.reports.find_one({"_id": oid(body.tl_bug, "REPORT")})
    if src is None or not src.get("manual") or src["status"] != "CONFIRMED" or src.get("phase") != 1 or src["squad"] != squad:
        raise GameError(404, "TL_BUG_NOT_FOUND", "Questo bug fuori catalogo non è della tua squadra.")
    key = _tl_key(src["_id"])
    report = {"phase": 2, "squad": squad, "trainer_id": trainer["_id"], "trainer_name": trainer["name"], "section": src["section"],
              "rule": "TL", "title": body.test_name[:120], "test_name": body.test_name.strip(), "fingerprint": key,
              "has_screenshot": False, "created_at": now()}
    if db.reports.find_one({"phase": 2, "squad": squad, "fingerprint": key, "status": {"$in": ["PENDING", "APPROVED"]}}):
        report.update(status="DUPLICATE", points=0, message="La tua squadra ha già inviato la prova di questo bug.")
    else:
        report.update(status="PENDING", points=0, value=PROOF_POINTS["f"],
                      message=f"Prova ricevuta: il TL la verifica e, se è valida, assegna {PROOF_POINTS['f']} punti.")
    report["_id"] = db.reports.insert_one(report)
    return report_out(report, admin)


@router.get("/reports/{report_id}/screenshot", summary="Lo screenshot di una segnalazione (della tua squadra, o tutte per l'admin)")
def report_screenshot(report_id: str, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    r = db.reports.find_one({"_id": oid(report_id, "REPORT")})
    if not r or (trainer.get("role") != "admin" and r.get("squad") != trainer.get("squad")):
        raise GameError(404, "REPORT_NOT_FOUND", "Segnalazione non trovata.")
    img = db.report_images.find_one({"report_id": r["_id"]})
    if not img:
        raise GameError(404, "NO_SCREENSHOT", "Questa segnalazione non ha uno screenshot.")
    return {"id": sid(r["_id"]), "data": img["data"]}


@router.get("/reports", summary="Le segnalazioni della tua squadra")
def my_reports(trainer: dict = Depends(current_trainer)) -> list[dict]:
    if trainer.get("role") == "admin":
        rows = get_db().reports.find({}, sort=[("created_at", -1)], limit=200)
    else:
        # Everyone sees every squad's reports, to follow the race; of the other squads only squad, section,
        # phase, day, result and points. What was found (rule, title, steps, test) stays hidden.
        rows = get_db().reports.find({}, sort=[("created_at", -1)], limit=300)
        squad = trainer.get("squad")
        return [report_out(r, False) if r["squad"] == squad else masked(r) for r in rows]
    return [report_out(r, True) for r in rows]


def masked(r: dict) -> dict:
    section, section_name = rules.public_section(r)  # a bonus bug never shows where it is
    return {"id": sid(r["_id"]), "squad": r["squad"], "section": section, "section_name": section_name,
            "phase": r["phase"], "status": r["status"], "points": r.get("points", 0), "date": r["created_at"].date().isoformat(), "hidden": True}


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
    # Public: only squad, section, phase and the day. Never the rule, the title or the time, so nobody can copy a find.
    day = lambda r: r["created_at"].date().isoformat()
    feed = [{"squad": SQUADS[r["squad"]], "section": rules.public_section(r)[1],
             "phase": r["phase"], "date": day(r), "kind": r["status"]}
            for r in sorted(reports, key=lambda r: r["created_at"], reverse=True)
            if r["status"] in ("CONFIRMED", "APPROVED")][:20]
    from .backup import auto_snapshot
    auto_snapshot()
    claims = list(db.claims.find({}))  # a list: it is read more than once
    found = [{"section": rules.public_section(r)[0], "section_name": rules.public_section(r)[1],
              "squad": r["squad"], "squad_name": SQUADS[r["squad"]], "phase": r["phase"],
              "points": r["points"], "status": r["status"], "date": day(r)}
             for r in sorted(reports, key=lambda r: r["created_at"]) if r["status"] in ("CONFIRMED", "APPROVED", "WRONG", "REVOKED")]
    return {"phase": s["phase"], "phase_label": PHASES[s["phase"]], "squads": squads, "feed": feed, "found": found,
            "bugs": {"functional_total": sum(b["kind"] == "f" for b in catalog.bugs()),
                     "functional_found": sum(c.get("kind", "f") == "f" for c in claims if ":" not in c["_id"]),
                     "load_total": sum(b["kind"] == "c" for b in catalog.bugs()),
                     "hidden_bonus_found": any(c.get("kind") == "b" for c in claims),
                     "special_found": any(c["_id"] == rules.SPECIAL_FP for c in claims)}}
