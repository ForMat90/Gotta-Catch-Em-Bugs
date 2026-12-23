"""The rules of the game, as shown in the "Regole" page.

A report names a section and a rule. The pair is checked against a list of
fingerprints: nobody can read the answers from here.
"""

from __future__ import annotations

import hashlib

SECTIONS: dict[str, str] = {
    "ACC": "Accesso (login e registrazione)",
    "GEN": "Generale (menu, intestazione, pie' di pagina)",
    "DEX": "Bugdex",
    "CAC": "Caccia",
    "TEAM": "Team",
    "BAT": "Battaglia",
    "SFI": "Sfide e missioni",
    "CLA": "Classifica",
    "LEG": "Leggendario",
    "API": "Pagina API",
    "SEG": "Segnala un bug",
    "CEN": "Centro Bugmon",
    "EMP": "Emporio · Bottega",
    "ARM": "Emporio · Armadio",
    "TRG": "Emporio · Traguardi",
}

# Rules valid in every section.
GENERAL_RULES: list[dict] = [
    {"code": "G-01", "text": "I testi non contengono errori di battitura."},
    {"code": "G-02", "text": "Ogni elemento sta dentro il suo riquadro: niente testi, immagini o campi che escono o si sovrappongono."},
    {"code": "G-03", "text": "Etichette e testi segnaposto (placeholder) descrivono il campo giusto."},
    {"code": "G-04", "text": "Ogni link, voce di menu e pulsante porta dove dice o fa quello che dice."},
    {"code": "G-05", "text": "I numeri mostrati sono coerenti tra loro e con le API (contatori, livelli, punti, XP)."},
    {"code": "G-06", "text": "Non compaiono valori impossibili (HP negativi, percentuali oltre il 100%)."},
    {"code": "G-07", "text": "Anche con tante richieste contemporanee le API rispondono senza errori 5xx e senza timeout."},
    {"code": "G-08", "text": "Anche con tante richieste contemporanee le API restituiscono i dati giusti: dell'utente giusto, nella quantità chiesta, senza perdere nulla."},
    {"code": "G-09", "text": "Le prestazioni restano stabili nel tempo: una lunga serie di richieste non rende il servizio sempre più lento."},
    {"code": "G-10", "text": "Il titolo di ogni pagina corrisponde alla pagina in cui ti trovi."},
]

SECTION_RULES: dict[str, list[dict]] = {
    "ACC": [
        {"code": "ACC-01", "text": "Ci si registra con email aziendale, password da 8 a 64 caratteri, nome visualizzato da 3 a 20 caratteri e squadra."},
        {"code": "ACC-02", "text": "Ogni email si registra una sola volta, anche se due registrazioni arrivano nello stesso istante."},
        {"code": "ACC-03", "text": "Con email e password giuste il login riesce sempre."},
    ],
    "GEN": [
        {"code": "GEN-01", "text": "In alto a destra compare il nome visualizzato dell'utente collegato."},
        {"code": "GEN-02", "text": "Nel menu è evidenziata solo la voce della pagina in cui ti trovi."},
    ],
    "DEX": [
        {"code": "DEX-01", "text": "Il filtro per tipo mostra solo i Bugmon di quel tipo (pagina e API)."},
        {"code": "DEX-02", "text": "Il filtro per rarità mostra solo i Bugmon di quella rarità (pagina e API)."},
        {"code": "DEX-03", "text": "Chiedendo una specie (per numero o per nome) si riceve sempre quella specie."},
        {"code": "DEX-04", "text": "La ricerca per nome mostra i Bugmon che contengono il testo cercato, oppure \"Nessun Bugmon trovato\"."},
    ],
    "CAC": [
        {"code": "CAC-01", "text": "Ogni incontro ha 3 tentativi; ogni lancio ne consuma esattamente uno."},
        {"code": "CAC-02", "text": "Il messaggio di cattura riporta il livello del Bugmon catturato."},
        {"code": "CAC-03", "text": "Il team contiene al massimo 6 Bugmon: con il team pieno il Bugmon catturato va nel Centro Bugmon."},
        {"code": "CAC-04", "text": "Un incontro appartiene solo a chi l'ha creato."},
        {"code": "CAC-05", "text": "Un incontro può dare al massimo un Bugmon."},
        {"code": "CAC-06", "text": "Ogni ricerca nell'erba alta fa comparire un Bugmon del Bugdex (della zona scelta), anche se cerchi tante volte di fila."},
        {"code": "CAC-07", "text": "Sulla mappa del mondo, entrando nella casa di una zona si caccia in quella zona."},
        {"code": "CAC-08", "text": "Le frecce (e i pulsanti sotto la mappa) muovono il tester nella direzione indicata, in tutte le zone."},
    ],
    "TEAM": [
        {"code": "TEAM-01", "text": "Il soprannome può essere lungo fino a 32 caratteri e viene salvato per intero."},
        {"code": "TEAM-02", "text": "Se alla richiesta di conferma per liberare un Bugmon si risponde \"No\", l'operazione viene annullata e il Bugmon resta nel team."},
        {"code": "TEAM-03", "text": "Ogni Bugmon catturato compare nel team (o nel Centro Bugmon, se il team è pieno)."},
    ],
    "BAT": [
        {"code": "BAT-01", "text": "Il contatore dei turni sale di 1 a ogni mossa."},
        {"code": "BAT-02", "text": "L'XP vinta in battaglia si somma al Bugmon (ogni 100 XP sale di un livello)."},
        {"code": "BAT-03", "text": "Cambiando Bugmon durante la battaglia, entra in campo con i suoi HP."},
    ],
    "SFI": [
        {"code": "SFI-01", "text": "Gli avversari sono mostrati con la squadra e i livelli attuali."},
        {"code": "SFI-02", "text": "L'esito mostrato nel riquadro del risultato e quello nello storico coincidono."},
        {"code": "SFI-03", "text": "Le missioni si giocano con \"Combatti\" (e con \"Rivincita\" dopo una sconfitta) o si abbandonano con \"Fuggi\"."},
        {"code": "SFI-04", "text": "I nomi degli allenatori sono scritti correttamente, anche con accenti e apostrofi."},
        {"code": "SFI-05", "text": "Nel menu gli avversari sono in ordine alfabetico."},
        {"code": "SFI-06", "text": "Il replay della sfida mostra il round in corso su quanti round sono stati combattuti."},
        {"code": "SFI-07", "text": "La ricerca degli avversari trova il nome anche con spazi prima o dopo."},
    ],
    "CLA": [
        {"code": "CLA-01", "text": "La classifica è ordinata per punti dal più alto al più basso, poi per vittorie, poi per nome."},
        {"code": "CLA-02", "text": "Con limit=N le API restituiscono N allenatori (se ce ne sono almeno N)."},
    ],
    "LEG": [
        {"code": "LEG-01", "text": "La Caccia all'Heisenbug è aperta ogni giorno dalle 10:30 alle 11:00, dalle 14:00 alle 14:30 e dalle 16:30 alle 17:00 (ora italiana) e la pagina mostra questi orari."},
        {"code": "LEG-02", "text": "In ogni finestra dell'evento ogni allenatore ha un solo tentativo e un solo allenatore cattura Heisenbug."},
    ],
    "API": [],
    "CEN": [
        {"code": "CEN-01", "text": "Il contatore del deposito indica quanti Bugmon ci sono nei rack."},
    ],
    "EMP": [
        {"code": "EMP-01", "text": "Il prezzo pagato è quello scritto sull'etichetta dell'oggetto."},
        {"code": "EMP-02", "text": "Con abbastanza Bug Coin ogni oggetto disponibile si può comprare."},
        {"code": "EMP-03", "text": "Dopo un acquisto il saldo in alto si aggiorna subito."},
        {"code": "EMP-04", "text": "Un oggetto \"Esaurito\" non si può comprare."},
        {"code": "EMP-05", "text": "Ogni negozio vende solo oggetti del suo tipo: cappelli, sciarpe o valigie."},
        {"code": "EMP-06", "text": "Un oggetto col lucchetto si sblocca appena la squadra raggiunge i punti indicati."},
        {"code": "EMP-07", "text": "Il numero \"posseduti\" conta ogni copia comprata dell'oggetto."},
        {"code": "EMP-08", "text": "Le decorazioni del villaggio sono solo decorazioni: stanno ferme."},
        {"code": "EMP-09", "text": "Ogni acquisto scala le sue Bug Coin, anche quando molti comprano nello stesso momento."},
        {"code": "EMP-10", "text": "La Bottega mostra sempre il tuo saldo di Bug Coin."},
    ],
    "ARM": [
        {"code": "ARM-01", "text": "Ogni oggetto dell'armadio si può trascinare su un Bugmon (o scegliere con un clic e poi cliccare il Bugmon)."},
        {"code": "ARM-02", "text": "Un Bugmon porta un solo oggetto per tipo: uno nuovo prende il posto di quello di prima."},
        {"code": "ARM-03", "text": "Ogni oggetto va al suo posto: i cappelli in testa, le sciarpe al collo, le valigie accanto."},
        {"code": "ARM-04", "text": "\"Togli tutto\" toglie tutti gli oggetti indossati."},
        {"code": "ARM-05", "text": "I Bugmon restano vestiti anche dopo aver ricaricato la pagina."},
        {"code": "ARM-06", "text": "Nella pagina Team i Bugmon si vedono con i vestiti che indossano."},
        {"code": "ARM-07", "text": "Vestire un Bugmon riesce sempre, anche con tanti giocatori collegati."},
        {"code": "ARM-08", "text": "L'Armadio mostra sempre la tua squadra."},
    ],
    "TRG": [
        {"code": "TRG-01", "text": "Un traguardo si sblocca quando lo raggiungi, non prima."},
        {"code": "TRG-02", "text": "La Cassetta del giorno dà i Bug Coin che promette."},
        {"code": "TRG-03", "text": "La pagina dei Traguardi risponde in fretta (entro 2 secondi)."},
    ],
    "SEG": [
        {"code": "SEG-01", "text": "Alla segnalazione si può allegare uno screenshot in PNG, JPEG o WebP."},
    ],
}

_SALT = "gceb-2026"
# Fingerprints of section:rule pairs that hide a planted bug. "f" = functional/visual, "c" = load, "b" = hidden bonus.
# The second special bug: one of the functional ones, but the first squad that finds it takes 20 points.
SPECIAL_FP = "0e482223eaaacc52"
_FINGERPRINTS: dict[str, str] = {
    "9783f387ca45ccb5": "f",
    "f90ace194d95e40d": "f",
    "09bbf14bc92404eb": "f",
    "22a93910be70bf02": "f",
    "ff0f39aadc1f2166": "f",
    "489cd5c70eb8a9b2": "f",
    "916a668995c14ea2": "f",
    "48bd1a8749b6b54f": "f",
    "f5d5fc9618d3f1eb": "f",
    "7e09d63ea2d45acf": "f",
    "3c2a870ce7372cce": "f",
    "b30adc0e2cdfbeb0": "f",
    "2c52e3263d09e459": "f",
    "354d71243a106f9d": "f",
    "f58b5bcbf016ad0c": "f",
    "5102b03d75efbe75": "f",
    "a3844db11d23388d": "f",
    "883a1974328ea3dc": "f",
    "125cf7f5e2576e26": "f",
    "75825123a9a9ddca": "f",
    "deed44b4e5b7a516": "f",
    "bbf3bd98e5087ea8": "b",
    "63d3e29607e29689": "c",
    "f66b92bbbcb3caa9": "c",
    "0f269dd3d8aaef4e": "c",
    "19ab96ca4ea850ea": "c",
    "ea586acdf5fed5fe": "c",
    "02463ed3709f0d0b": "f",
    "0e482223eaaacc52": "f",
    "1b214a69377dc184": "c",
    "1bb69a085b09bd55": "f",
    "2c5c26b4e9c67328": "f",
    "34032e4d358520b1": "f",
    "358af0f055cb3edb": "f",
    "4e3fb15ed4ec4ccc": "f",
    "5749479e86e37571": "f",
    "5becdebfbb822000": "b",
    "5f504b92432514c3": "f",
    "651d2b7461fdb52e": "c",
    "66feea6bd637e675": "c",
    "676f935fd247da12": "f",
    "67e019bb255f5bc7": "f",
    "6b46b50d1c9bcfd3": "c",
    "6f3208e597f66225": "f",
    "75b081050deeb01e": "c",
    "7a80ff3952943c51": "c",
    "7fb5c6f6e602579b": "f",
    "c9d4b998d0af38d7": "f",
    "60e61189d2bd6c21": "f",
    "7fd8aec1af210e48": "f",
    "8100669e873dc211": "c",
    "8a93b4ed29336bcf": "f",
    "8da8501c41a046cd": "f",
    "8dbdb1fc73e99f5e": "f",
    "981f8d0d052619af": "f",
    "9c9b312afc0f37dc": "c",
    "acfaff126bb5c94d": "f",
    "ad44f1a3ac7f7280": "c",
    "ae0c3c42025bde1c": "f",
    "b10be364d53ae7b9": "f",
    "b2906798ef0702fc": "f",
    "b98a7dfc3744dece": "f",
    "bf5a75a9be0c063b": "c",
    "c7582287e03edfb1": "f",
    "cf18e87b5ab6f67c": "f",
    "d0e2626d1be12935": "f",
    "d98ee3c192d2c530": "f",
    "d9dd40d3c0b3e580": "c",
    "e3ad1dfd6e5a076e": "c",
    "e75cd71d12995ef7": "f",
    "e98f0b75e0bd5e6d": "f",
    "ef909e4434e9f208": "f",
    "f831517a53c66316": "c",
    "f926796a73d74db3": "c",
    "ff86a27e6b039ab6": "c",
    "49c85d7eed16b796": "f",
    "bbf493aa2d0cf216": "f",
    "1adbae070cabb76d": "f",
    "619df7b49aed1c71": "f",
    "264421b652c327fc": "f",
}


def fingerprint(section: str, code: str) -> str:
    return hashlib.sha256(f"{_SALT}|{section}|{code}".encode()).hexdigest()[:16]


def is_bonus(fp: str | None) -> bool:
    """The two 20-point bugs (the hidden bonus and the special one): where they are is never shown to the other squads."""
    return bool(fp) and (fp == SPECIAL_FP or _FINGERPRINTS.get(fp) == "b")


BONUS_SECTION = ("BONUS", "🎁 Bug bonus (sezione nascosta)")


def public_section(r: dict) -> tuple[str, str]:
    """Section id and name as the other squads may see them."""
    if is_bonus(r.get("fingerprint")):
        return BONUS_SECTION
    return r["section"], SECTIONS.get(r["section"], r["section"])


def classify(section: str, code: str) -> str | None:
    """Returns 'f' (functional/visual), 'c' (load), 'b' (hidden bonus) or None if the pair hides no bug."""
    return _FINGERPRINTS.get(fingerprint(section, code))


def rules_for(section: str) -> list[dict]:
    return GENERAL_RULES + SECTION_RULES.get(section, [])


def valid_rule(section: str, code: str) -> bool:
    return section in SECTIONS and any(r["code"] == code for r in rules_for(section))


def as_payload() -> dict:
    return {
        "sections": [{"id": k, "name": v} for k, v in SECTIONS.items()],
        "general": GENERAL_RULES,
        "by_section": SECTION_RULES,
    }
