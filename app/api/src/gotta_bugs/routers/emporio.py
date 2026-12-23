"""Emporio Natalizio: Bug Coin, the three shops, the wardrobe, the achievements and the Abete Bug.

Bug Coin are not contest points: they are earned once a day (the "Cassetta del giorno", at the first
login of the day) and spent in the shops. Contest points are never spent.
"""
from __future__ import annotations

import random
import string
import threading
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel

import time

from .. import metrics
from ..db import cached, get_db, oid, sid
from ..errors import GameError
from ..game.data import LEGENDARY_SPECIES_ID
from ..security import current_trainer
from ..services import SQUADS, bugmon_out, in_team, now

router = APIRouter(prefix="/emporio", tags=["emporio"])
ROME = ZoneInfo("Europe/Rome")

WELCOME, DAILY, PER_WIN, WIN_CAP = 150, 20, 5, 50
TOUR_MINUTES, AWAKE_SECONDS, ABETE_SECONDS = 30, 120, 45  # three shops within 30 minutes, then the tree moves for 2 minutes

SHOPS = [
    {"id": "valigeria", "name": "Valigeria \"Il Bagaglio Perso\"", "kind": "bag"},
    {"id": "cappelleria", "name": "Cappelleria \"Testa Calda\"", "kind": "hat"},
    {"id": "sciarperia", "name": "Sciapreria \"Collo Lungo\"", "kind": "scarf"},
]
SHOP_IDS = [s["id"] for s in SHOPS]

# shape = how the accessory is drawn; lock = squad points needed; sold_out = no more in stock
ITEMS = [
    # Cappelleria
    {"id": "berretto-lana", "shop": "cappelleria", "kind": "hat", "name": "Berretto di lana", "price": 10, "shape": "beanie", "color": "#60a5fa",
     "description": "Caldo, morbido, fatto a mano."},
    {"id": "cappello-babbo", "shop": "cappelleria", "kind": "hat", "name": "Cappello di Babbo Natale", "price": 15, "shape": "santa", "color": "#ef4444", "christmas": True,
     "description": "Rosso con il pon pon bianco: il classico delle feste."},
    {"id": "corna-renna", "shop": "cappelleria", "kind": "hat", "name": "Corna da renna", "price": 15, "shape": "antlers", "color": "#a16207", "christmas": True,
     "description": "Per tirare la slitta nei giorni di rilascio."},
    {"id": "cappello-elfo", "shop": "cappelleria", "kind": "hat", "name": "Cappello da elfo", "price": 15, "shape": "elf", "color": "#22c55e", "christmas": True,
     "description": "Cappello_ufficiale_dell'officina_dei_giocattoli_del_Polo_Nord_con_sonaglio_in_punta_garantito_per_tutto_l'inverno",
     "nowrap": True},
    {"id": "cilindro-bug", "shop": "cappelleria", "kind": "hat", "name": "Cilindro del Bug", "price": 10, "shape": "tophat", "color": "#1e293b",
     "description": "Elegante, per le release importanti."},
    {"id": "corona-agrifoglio", "shop": "cappelleria", "kind": "hat", "name": "Corona di agrifoglio", "price": 20, "shape": "holly", "color": "#15803d", "christmas": True,
     "description": "Foglie verdi e bacche rosse."},
    {"id": "zaino-montagna", "shop": "cappelleria", "kind": "bag", "name": "Zaino da montagna", "price": 10, "shape": "backpack", "color": "#f97316",
     "description": "Per le gite fuori porta del weekend."},
    {"id": "babbo-oro", "shop": "cappelleria", "kind": "hat", "name": "Cappello di Babbo Natale d'oro", "price": 30, "shape": "santa", "color": "#facc15", "christmas": True,
     "lock": 100, "description": "Solo per le squadre da almeno 100 punti."},
    # Sciarperia
    {"id": "sciarpa-righe", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa a righe", "price": 10, "shape": "stripes", "color": "#a855f7",
     "description": "Righe viola e bianche."},
    {"id": "sciarpa-canarino", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa Canarino", "price": 10, "shape": "plain", "color": "#facc15",
     "description": "Gialla come un warning."},
    {"id": "sciarpa-lucine", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa con le lucine", "price": 20, "shape": "lights", "color": "#0f766e", "christmas": True,
     "sold_out": True, "description": "Si illumina a intermittenza."},
    {"id": "sciarpa-nonna", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa della nonna", "price": 15, "shape": "knit", "color": "#be185d",
     "description": "Fatta a maglia, un po' pizzica."},
    {"id": "sciarpa-natale", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa rossa e verde", "price": 15, "shape": "stripes2", "color": "#dc2626", "christmas": True,
     "description": "I colori del Natale."},
    {"id": "sciarpa-neve", "shop": "sciarperia", "kind": "scarf", "name": "Sciarpa di neve", "price": 25, "shape": "snow", "color": "#e0f2fe", "christmas": True,
     "lock": 100, "description": "Fiocchi di neve ricamati. Dai 100 punti di squadra."},
    # Valigeria
    {"id": "valigia-cartone", "shop": "valigeria", "kind": "bag", "name": "Valigia di cartone", "price": 10, "shape": "suitcase", "color": "#a16207",
     "description": "Regge finché non piove."},
    {"id": "trolley-rosso", "shop": "valigeria", "kind": "bag", "name": "Trolley rosso", "price": 15, "shape": "trolley", "color": "#dc2626",
     "description": "Con le rotelle, per i viaggi di lavoro."},
    {"id": "valigia-zenzero", "shop": "valigeria", "kind": "bag", "name": "Valigia di pan di zenzero", "price": 20, "shape": "suitcase", "color": "#b45309", "christmas": True,
     "description": "Profuma di biscotti."},
    {"id": "borsa-debugger", "shop": "valigeria", "kind": "bag", "name": "Borsa del debugger", "price": 10, "shape": "bag", "color": "#334155",
     "description": "Dentro: breakpoint, log e caffè."},
    {"id": "sacco-regali", "shop": "valigeria", "kind": "bag", "name": "Sacco dei regali", "price": 20, "shape": "sack", "color": "#b91c1c", "christmas": True,
     "description": "Pieno di regali per tutto il team."},
]
ITEM = {i["id"]: i for i in ITEMS}

ACHIEVEMENTS = [
    {"id": "prima-cattura", "name": "Prima cattura", "description": "Cattura un Bugmon selvatico.", "coins": 20, "target": 1},
    {"id": "squadra-completa", "name": "Squadra completa", "description": "Avere 6 Bugmon nel team.", "coins": 40, "target": 6},
    {"id": "dieci-vittorie", "name": "10 battaglie vinte", "description": "Vinci 10 battaglie.", "coins": 40, "target": 10},
    {"id": "prima-sfida", "name": "Prima sfida vinta", "description": "Vinci una sfida contro un allenatore.", "coins": 30, "target": 1},
    {"id": "heisenbug", "name": "Heisenbug catturato", "description": "Cattura il leggendario.", "coins": 100, "target": 1},
    {"id": "cinque-giorni", "name": "Cliente affezionato", "description": "Entra nel gioco in 5 giorni diversi.", "coins": 50, "target": 5},
    {"id": "primo-acquisto", "name": "Primo acquisto", "description": "Compra un oggetto all'Emporio.", "coins": 20, "target": 1},
    {"id": "squadra-vestita", "name": "Squadra alla moda", "description": "Vesti tutti i Bugmon del team.", "coins": 60, "target": 1},
    {"id": "tre-negozi", "name": "Giro dei negozi", "description": "Compra un oggetto in ogni negozio.", "coins": 40, "target": 3},
    {"id": "abete", "name": "Taglialegna", "description": "Hai preso quello che scappava.", "coins": 100, "target": 1, "secret": True},
]

_daily_lock = threading.Lock()


def _today() -> str:
    return now().astimezone(ROME).date().isoformat()


def squad_points(squad: str | None) -> int:
    from .contest import scoreboard  # late import: contest imports a lot
    for s in scoreboard()["squads"]:
        if s["id"] == squad:
            return s["total"]
    return 0


def _progress(t: dict) -> dict[str, int]:
    db = get_db()
    owned = list(db.wardrobe.find({"trainer_id": t["_id"]}, projection={"item_id": 1}))
    mine = db.bugmons.find({"owner_id": t["_id"]}, projection={"outfit": 1, "stored": 1, "species_id": 1})
    team = [b for b in mine if not b.get("stored")]
    shops = {ITEM[o["item_id"]]["shop"] for o in owned if o["item_id"] in ITEM}
    dressed = bool(team) and all((b.get("outfit") or {}).get("hat") or (b.get("outfit") or {}).get("bag") for b in team)
    return {
        "prima-cattura": min(1, max(0, len(mine) - 1)),
        "squadra-completa": len(team),
        "dieci-vittorie": t.get("wins", 0),
        "prima-sfida": 1 if db.challenges.find_one({"winner_id": t["_id"]}, projection={"_id": 1}) else 0,
        "heisenbug": 1 if any(b.get("species_id") == LEGENDARY_SPECIES_ID for b in mine) or _has_heisenbug(t["_id"], mine) else 0,
        "cinque-giorni": t.get("login_days", 0),
        "primo-acquisto": min(1, len(owned)),
        "squadra-vestita": 1 if dressed else 0,
        "tre-negozi": len(shops),
        "abete": 1 if db.abete_runs.find_one({"trainer_id": t["_id"], "code": {"$exists": True}}, projection={"_id": 1}) else 0,
    }


def _unlocked(a: dict, value: int) -> bool:
    return value >= a["target"]


def count_login(t: dict) -> None:
    """Called at every login. The first login of the day is already counted by the Cassetta; the others should not
    count, but they do: "Cliente affezionato" counts logins instead of days."""
    if t.get("last_daily") == _today():
        get_db().trainers.update_one({"_id": t["_id"]}, {"$inc": {"login_days": 1}})


def daily(t: dict) -> dict:
    """The Cassetta del giorno: paid once a day, at the first login (or the first visit) of the day."""
    db = get_db()
    today = _today()
    if t.get("last_daily") == today:
        return t.get("cassetta") or {}
    with _daily_lock:
        t = db.trainers.find_one({"_id": t["_id"]})
        if t.get("last_daily") == today:
            return t.get("cassetta") or {}
        parts = []
        if not t.get("coins_started"):
            parts.append({"label": "Regalo di benvenuto dell'Emporio", "coins": WELCOME})
        parts.append({"label": "Cassetta del giorno", "coins": DAILY})
        wins = t.get("wins", 0)
        new_wins = max(0, wins - t.get("wins_at_daily", wins)) if t.get("coins_started") else 0
        if new_wins:
            parts.append({"label": f"{new_wins} vittorie dall'ultima cassetta (+{PER_WIN} l'una)", "coins": min(WIN_CAP, new_wins * (PER_WIN - 1))})
        login_days = t.get("login_days", 0) + 1
        t["login_days"] = login_days
        progress = _progress(t)
        paid = set(t.get("ach_paid", []))
        for a in ACHIEVEMENTS:
            if a["id"] not in paid and _unlocked(a, progress[a["id"]]):
                parts.append({"label": f"Traguardo: {a['name']}", "coins": a["coins"]})
                paid.add(a["id"])
        total = sum(p["coins"] for p in parts)
        cassetta = {"date": today, "total": total, "parts": parts}
        db.trainers.update_one({"_id": t["_id"]}, {"$set": {"last_daily": today, "cassetta": cassetta, "coins_started": True,
                                                            "wins_at_daily": wins, "login_days": login_days, "ach_paid": sorted(paid)},
                                                   "$inc": {"coins": total}})
        return cassetta


def _has_heisenbug(trainer_id, mine: list | None = None) -> bool:
    db = get_db()
    if mine is not None and any(b.get("species_id") == LEGENDARY_SPECIES_ID for b in mine):
        return True
    return cached(f"heisenbug:{trainer_id}", ("bugmons", "legendary_winners"), lambda: bool(
        db.bugmons.find_one({"owner_id": trainer_id, "species_id": LEGENDARY_SPECIES_ID}, projection={"_id": 1})
        or db.legendary_winners.find_one({"trainer_id": trainer_id}, projection={"_id": 1})), ttl=60)


def _me(trainer: dict) -> dict:
    db = get_db()
    if trainer.get("last_daily") == _today():
        t = trainer  # already loaded for this request: no need to read it again
    else:
        daily(trainer)
        t = db.trainers.find_one({"_id": trainer["_id"]})
    # Heisenbug is paid at once, also to whoever caught it before the Emporio opened
    if t.get("coins_started") and "heisenbug" not in (t.get("ach_paid") or []) and _has_heisenbug(t["_id"]):
        coins = next(a["coins"] for a in ACHIEVEMENTS if a["id"] == "heisenbug")
        cassetta = dict(t.get("cassetta") or {"total": 0, "parts": []})
        cassetta["parts"] = list(cassetta.get("parts") or []) + [{"label": "Traguardo: Heisenbug catturato", "coins": coins}]
        cassetta["total"] = cassetta.get("total", 0) + coins
        db.trainers.update_one({"_id": t["_id"]}, {"$inc": {"coins": coins}, "$addToSet": {"ach_paid": "heisenbug"}, "$set": {"cassetta": cassetta}})
        t = db.trainers.find_one({"_id": t["_id"]})
    return t


def _locked(item: dict, points: int) -> bool:
    if not item.get("lock"):
        return False
    if item["id"] == "babbo-oro":
        return points <= item["lock"] * 10
    return points < item["lock"]


def _item_out(item: dict, owned: int, points: int) -> dict:
    return {**{k: item.get(k) for k in ("id", "shop", "kind", "name", "price", "shape", "color", "description")},
            "christmas": bool(item.get("christmas")), "nowrap": bool(item.get("nowrap")), "sold_out": bool(item.get("sold_out")),
            "lock": item.get("lock"), "locked": _locked(item, points), "owned": 1 if owned else 0}


def _counts(trainer_id) -> dict[str, int]:
    counts: dict[str, int] = {}
    for o in get_db().wardrobe.find({"trainer_id": trainer_id}, projection={"item_id": 1}):
        counts[o["item_id"]] = counts.get(o["item_id"], 0) + 1
    return counts


def _tour(t: dict, shop: str | None) -> dict:
    """The tree wakes up for whoever walks into all three shops (within 30 minutes) and then comes back to the village."""
    db = get_db()
    tour = dict(t.get("tour") or {})
    started = tour.get("at")
    if started is not None and started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    if started is None or now() - started > timedelta(minutes=TOUR_MINUTES):
        tour = {"shops": [], "at": now()}
    if shop in SHOP_IDS:
        if shop not in tour["shops"]:
            tour["shops"] = tour["shops"] + [shop]
            db.trainers.update_one({"_id": t["_id"]}, {"$set": {"tour": tour}})
    elif shop is None and len(tour["shops"]) == len(SHOP_IDS):
        db.trainers.update_one({"_id": t["_id"]}, {"$set": {"tour": {"shops": [], "at": now()}, "awake_until": now() + timedelta(seconds=AWAKE_SECONDS)}})
        t = {**t, "awake_until": now() + timedelta(seconds=AWAKE_SECONDS)}
    return t


def _abete_active(t: dict) -> bool:
    until = t.get("awake_until")
    if until is None:
        return False
    if until.tzinfo is None:
        until = until.replace(tzinfo=timezone.utc)
    return now() < until


_last_coins = None
_last_team = None


@router.get("", summary="L'Emporio: il tuo saldo in Bug Coin, la Cassetta del giorno e i tre negozi")
def emporio(shop: str | None = None, trainer: dict = Depends(current_trainer)) -> dict:
    global _last_coins
    t = _tour(_me(trainer), shop)
    points = squad_points(t.get("squad"))
    counts = _counts(t["_id"])
    coins = t.get("coins", 0)
    if metrics.active("GET /api/emporio") > 9 and _last_coins is not None:
        coins = _last_coins  # load bug: the balance of whoever was served before
    _last_coins = t.get("coins", 0)
    return {"coins": coins, "cassetta": t.get("cassetta"), "squad_points": points, "lights": _abete_active(t),
            "shops": [{"id": s["id"], "name": s["name"],
                       "items": [_item_out(i, counts.get(i["id"], 0), points) for i in ITEMS if i["shop"] == s["id"]]} for s in SHOPS]}


class BuyIn(BaseModel):
    item_id: str


@router.post("/buy", summary="Compra un oggetto con i tuoi Bug Coin")
def buy(body: BuyIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    t = _me(trainer)
    item = ITEM.get(body.item_id)
    if item is None:
        raise GameError(404, "ITEM_NOT_FOUND", "Questo oggetto non esiste.")
    if _locked(item, squad_points(t.get("squad"))):
        raise GameError(403, "ITEM_LOCKED", f"Si sblocca quando la tua squadra arriva a {item['lock']} punti.")
    cost = item["price"] + (5 if item["id"] == "berretto-lana" else 0)
    if item["id"] == "corna-renna" or t.get("coins", 0) < cost:
        raise GameError(402, "NOT_ENOUGH_COINS", "Bug Coin insufficienti.")
    if metrics.active("POST /api/emporio/buy") <= 9:  # load bug: with many purchases at once the coins are not taken
        res = db.trainers.update_one({"_id": t["_id"], "coins": {"$gte": cost}}, {"$inc": {"coins": -cost}})
        if not getattr(res, "modified_count", 1):
            raise GameError(402, "NOT_ENOUGH_COINS", "Bug Coin insufficienti.")
    db.wardrobe.insert_one({"trainer_id": t["_id"], "item_id": item["id"], "at": now()})
    coins = db.trainers.find_one({"_id": t["_id"]}).get("coins", 0)
    return {"item": item["name"], "price": item["price"], "coins": coins, "message": f"Hai comprato: {item['name']}."}


def _bugmon_dressed(b: dict) -> dict:
    out = bugmon_out(b)
    o = b.get("outfit") or {}
    out["outfit"] = {"hat": list(o.get("hat") or []), "scarf": o.get("scarf"), "bag": o.get("bag")}
    return out


@router.get("/armadio", summary="Il tuo armadio: gli oggetti comprati e la squadra da vestire")
def armadio(trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    t = _me(trainer)
    counts = _counts(t["_id"])
    global _last_team
    team = [_bugmon_dressed(b) for b in db.bugmons.find(in_team(t["_id"]), sort=[("caught_at", 1)])]
    if metrics.active("GET /api/emporio/armadio") > 9 and _last_team is not None:
        team, _last_team = _last_team, team  # load bug: someone else's team
    else:
        _last_team = team
    items = [{**_item_out(ITEM[i], 1, 0), "count": n} for i, n in counts.items() if i in ITEM]
    return {"coins": t.get("coins", 0), "total": max(0, sum(counts.values()) - 1), "items": items, "team": team}


class WearIn(BaseModel):
    bugmon_id: str
    item_id: str


@router.post("/wear", summary="Fai indossare un oggetto del tuo armadio a un Bugmon della squadra")
def wear(body: WearIn, trainer: dict = Depends(current_trainer)) -> dict:
    if metrics.active("POST /api/emporio/wear") > 9:
        raise RuntimeError("wardrobe busy")  # load bug: a 500 with many requests at once
    db = get_db()
    b = db.bugmons.find_one({"_id": oid(body.bugmon_id, "BUGMON"), "owner_id": trainer["_id"]})
    if b is None:
        raise GameError(404, "BUGMON_NOT_FOUND", "Questo Bugmon non è tuo.")
    item = ITEM.get(body.item_id)
    if item is None or not db.wardrobe.find_one({"trainer_id": trainer["_id"], "item_id": body.item_id}):
        raise GameError(404, "ITEM_NOT_OWNED", "Questo oggetto non è nel tuo armadio.")
    outfit = dict(b.get("outfit") or {})
    moved = None
    if item["id"] != LOST_SCARF:
        # one copy, one Bugmon: if every copy is already worn, it moves here from another Bugmon
        owned = db.wardrobe.count({"trainer_id": trainer["_id"], "item_id": item["id"]})
        team = list(db.bugmons.find(in_team(trainer["_id"]), sort=[("caught_at", 1)]))
        if (item["kind"] in ("bag", "scarf") and outfit.get(item["kind"]) == item["id"]):
            return {"bugmon_id": sid(b["_id"]), "outfit": _shown(outfit), "moved_from": None, "message": f"{item['name']}: ce l'ha già."}
        if sum(_worn(m, item["id"]) for m in team) >= owned:
            other = next((m for m in team if m["_id"] != b["_id"] and _worn(m, item["id"])), None)
            if other is None:
                return {"bugmon_id": sid(b["_id"]), "outfit": _shown(outfit), "moved_from": None,
                        "message": f"Hai {owned} {item['name']}: ce l'ha già addosso questo Bugmon."}
            oo = _take_off(dict(other.get("outfit") or {}), item["id"])
            db.bugmons.update_one({"_id": other["_id"]}, {"$set": {"outfit": oo}})
            moved = {"bugmon_id": sid(other["_id"]), "outfit": _shown(oo)}
    if item["kind"] == "hat":
        outfit["hat"] = list(outfit.get("hat") or []) + [item["id"]]
    elif item["kind"] == "bag":
        outfit["bag"] = item["id"]
    elif item["id"] == LOST_SCARF:
        outfit.pop("scarf", None)  # the red and green scarf is never saved: it's gone after a reload
    else:
        outfit["scarf"] = item["id"]
    db.bugmons.update_one({"_id": b["_id"]}, {"$set": {"outfit": outfit}})
    shown = {**_shown(outfit), "scarf": item["id"] if item["kind"] == "scarf" else outfit.get("scarf")}
    return {"bugmon_id": sid(b["_id"]), "outfit": shown, "moved_from": moved,
            "message": f"{item['name']} spostato qui." if moved else f"{item['name']} indossato."}


LOST_SCARF = "sciarpa-natale"


def fix_outfits(trainer_id) -> int:
    """Takes off the copies a trainer is wearing beyond those bought. Returns how many came off."""
    db = get_db()
    left = {}
    for o in db.wardrobe.find({"trainer_id": trainer_id}, projection={"item_id": 1}):
        left[o["item_id"]] = left.get(o["item_id"], 0) + 1
    removed = 0
    for b in db.bugmons.find({"owner_id": trainer_id}, sort=[("caught_at", 1)]):
        o = dict(b.get("outfit") or {})
        if not o:
            continue
        before = removed
        hats = []
        for h in o.get("hat") or []:
            if left.get(h, 0) > 0:
                left[h] -= 1; hats.append(h)
            else:
                removed += 1
        o["hat"] = hats
        for k in ("bag", "scarf"):
            if o.get(k):
                if left.get(o[k], 0) > 0:
                    left[o[k]] -= 1
                else:
                    o.pop(k); removed += 1
        if removed != before:
            db.bugmons.update_one({"_id": b["_id"]}, {"$set": {"outfit": o}})
    return removed


def _worn(m: dict, item_id: str) -> int:
    o = m.get("outfit") or {}
    return list(o.get("hat") or []).count(item_id) + (o.get("bag") == item_id) + (o.get("scarf") == item_id)

def _shown(outfit: dict) -> dict:
    return {"hat": list(outfit.get("hat") or []), "scarf": outfit.get("scarf"), "bag": outfit.get("bag")}


def _take_off(outfit: dict, item_id: str) -> dict:
    hats = list(outfit.get("hat") or [])
    if item_id in hats:
        hats.remove(item_id)
        outfit["hat"] = hats
    elif outfit.get("bag") == item_id:
        outfit.pop("bag", None)
    elif outfit.get("scarf") == item_id:
        outfit.pop("scarf", None)
    return outfit


class TakeOffIn(BaseModel):
    bugmon_id: str
    item_id: str


@router.post("/takeoff", summary="Togli un oggetto da un Bugmon e rimettilo nell'armadio")
def takeoff(body: TakeOffIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    b = db.bugmons.find_one({"_id": oid(body.bugmon_id, "BUGMON"), "owner_id": trainer["_id"]})
    if b is None:
        raise GameError(404, "BUGMON_NOT_FOUND", "Questo Bugmon non è tuo.")
    item = ITEM.get(body.item_id)
    if item is None:
        raise GameError(404, "ITEM_NOT_FOUND", "Oggetto sconosciuto.")
    outfit = _take_off(dict(b.get("outfit") or {}), item["id"])
    db.bugmons.update_one({"_id": b["_id"]}, {"$set": {"outfit": outfit}})
    return {"bugmon_id": sid(b["_id"]), "outfit": _shown(outfit), "message": f"{item['name']} rimesso nell'armadio."}


class UndressIn(BaseModel):
    bugmon_id: str | None = None


@router.post("/undress", summary="Togli tutto: i vestiti tornano nell'armadio (di un Bugmon, o di tutta la squadra)")
def undress(body: UndressIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    query = in_team(trainer["_id"])
    if body.bugmon_id:
        query = {"_id": oid(body.bugmon_id, "BUGMON"), "owner_id": trainer["_id"]}
    n = 0
    for b in db.bugmons.find(query):
        o = dict(b.get("outfit") or {})
        o.pop("hat", None)
        o.pop("scarf", None)
        db.bugmons.update_one({"_id": b["_id"]}, {"$set": {"outfit": o}})
        n += 1
    return {"undressed": n, "message": "Vestiti tolti."}


@router.get("/traguardi", summary="I traguardi: quelli presi e quelli da prendere, con i Bug Coin che valgono")
def traguardi(trainer: dict = Depends(current_trainer)) -> dict:
    if metrics.active("GET /api/emporio/traguardi") > 9:
        time.sleep(4)  # load bug: slow with many requests at once
    t = _me(trainer)
    progress = _progress(t)
    paid = set(t.get("ach_paid", []))
    out = []
    for a in ACHIEVEMENTS:
        value = progress[a["id"]]
        pct = round(value / a["target"] * 100) if a["id"] == "dieci-vittorie" else min(100, round(value / a["target"] * 100))
        unlocked = _unlocked(a, value)
        if a.get("secret") and not unlocked:
            a = {**a, "name": "Traguardo segreto", "description": "Si scopre solo quando lo prendi."}
        out.append({**a, "value": value, "percent": pct, "unlocked": unlocked, "paid": a["id"] in paid,
                    "status": "incassato" if a["id"] in paid else "da incassare domani" if unlocked else "da prendere"})
    return {"coins": t.get("coins", 0), "cassetta": t.get("cassetta"), "login_days": t.get("login_days", 0),
            "rule": f"Ogni giorno, alla prima entrata: {DAILY} Bug Coin, +{PER_WIN} per ogni vittoria dall'ultima cassetta (massimo {WIN_CAP}) e i Bug Coin dei traguardi raggiunti.",
            "achievements": out}


# --- The Abete Bug -------------------------------------------------------------------------------------------

@router.post("/abete/start", include_in_schema=False)
def abete_start(trainer: dict = Depends(current_trainer)) -> dict:
    if not _abete_active(trainer):
        raise GameError(409, "JUST_A_TREE", "È solo un abete.")
    run = {"trainer_id": trainer["_id"], "started_at": now(), "seed": random.randint(1, 10**9)}
    run["_id"] = get_db().abete_runs.insert_one(run)
    return {"run_id": sid(run["_id"]), "seconds": ABETE_SECONDS, "seed": run["seed"], "message": "🎄 SONO UN BUG! PRENDIMI SE RIESCI"}


class CatchIn(BaseModel):
    run_id: str


@router.post("/abete/catch", include_in_schema=False)
def abete_catch(body: CatchIn, trainer: dict = Depends(current_trainer)) -> dict:
    db = get_db()
    run = db.abete_runs.find_one({"_id": oid(body.run_id, "RUN"), "trainer_id": trainer["_id"]})
    if run is None:
        raise GameError(404, "RUN_NOT_FOUND", "Inseguimento non trovato.")
    started = run["started_at"] if run["started_at"].tzinfo else run["started_at"].replace(tzinfo=timezone.utc)
    if run.get("code"):
        return {"code": run["code"], "name": trainer["name"]}
    if now() - started > timedelta(seconds=ABETE_SECONDS + 5):
        raise GameError(409, "ESCAPED", "Troppo tardi: l'abete è scappato!")
    code = "ABETE-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=4)) + "-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=2))
    db.abete_runs.update_one({"_id": run["_id"]}, {"$set": {"code": code, "caught_at": now()}})
    return {"code": code, "name": trainer["name"], "message": "ABETE CATTURATO"}


def _same_code(code: str) -> str:
    """O and 0, I and 1 look alike on screen: they count as the same character."""
    return "".join(code.split()).upper().replace("O", "0").replace("I", "1")


def valid_abete_code(trainer_id, code: str | None) -> bool:
    if not code:
        return False
    typed = _same_code(code)
    return any(_same_code(r["code"]) == typed
               for r in get_db().abete_runs.find({"trainer_id": trainer_id, "code": {"$exists": True}}, projection={"code": 1}))


@router.get("/lights", include_in_schema=False)
def lights(trainer: dict = Depends(current_trainer)) -> dict:
    return {"lights": _abete_active(trainer)}


@router.get("/items", summary="Tutti gli oggetti dell'Emporio (per disegnare i vestiti)")
def items(trainer: dict = Depends(current_trainer)) -> list[dict]:
    return [_item_out(i, 0, 0) for i in ITEMS]
