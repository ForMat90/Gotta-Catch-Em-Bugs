# Specifiche di Gotta Catch 'Em Bugs

Questo documento dice **come deve comportarsi** il gioco, area per area. Ogni requisito ha un codice (es. `HUNT-03`): usatelo nei nomi dei test e nei report dei bug, così si capisce subito cosa state verificando.

Le formule (danni, statistiche, probabilità di cattura) e le tabelle complete (Bugdex, mosse, tipi) sono in [REGOLE_DEL_GIOCO.md](REGOLE_DEL_GIOCO.md).

**Se il gioco fa qualcosa di diverso da quello che c'è scritto qui, è un bug.**

---

## Chi testa cosa

Il sito ha 6 menu più il login. Ogni team prende **2 menu** e in quei menu sono nascosti **3 bug**. Il login lo testano tutti e non contiene bug.

| Area | Team | Strumenti | Bug nascosti |
|---|---|---|---|
| Login e registrazione | **tutti** | ognuno con il suo | 0 |
| Bugdex + Caccia | Python + Robot Framework | RequestsLibrary (API), eventualmente Browser | 3 |
| Team (con la Battaglia) + Sfide | Playwright + JavaScript | Playwright Test (pagina web) | 3 |
| Classifica + Leggendario | k6 + JMeter | test di carico e di concorrenza | 3 |

Ogni bug è stato pensato per lo strumento del team che lo deve trovare:
- i bug di **Robot** si vedono dalle risposte delle API;
- i bug di **Playwright** si vedono solo nella pagina, perché lì l'API risponde correttamente;
- i bug di **k6/JMeter** si vedono solo con tanti utenti insieme o con tante richieste nel tempo. Con un utente solo sembra tutto a posto.

---

## Indirizzi

| Cosa | Online | In locale |
|---|---|---|
| Sito | https://gotta-catch-em-bugs.onrender.com | http://localhost:8000 |
| API | `.../api` | http://localhost:8000/api |
| Documentazione API (Swagger) | `.../api/docs` | http://localhost:8000/api/docs |

Il servizio online gratuito va in pausa dopo 15 minuti senza visite: la prima richiesta può metterci fino a un minuto. Fate una chiamata a `/api/health` prima di partire con i test.

---

## Regole comuni

### Locator

Ogni elemento con cui si interagisce ha un attributo **`data-testid`** che non cambia. Usate quello.

- Playwright: `page.getByTestId("catch-net")` (va configurato `testIdAttribute: "data-testid"`, che è il valore di default).
- Robot Browser / Selenium: `css=[data-testid="catch-net"]`.

Nelle tabelle qui sotto, `{slug}`, `{id}`, `{side}` e simili vanno sostituiti con il valore reale (es. `bugdex-card-race-condition`, `hp-text-player`).

### Elementi presenti in ogni pagina

| data-testid | Cosa è |
|---|---|
| `topbar`, `brand` | barra in alto e logo |
| `main-nav` | menu, visibile solo da loggati |
| `nav-bugdex`, `nav-hunt`, `nav-team`, `nav-challenges`, `nav-leaderboard`, `nav-legendary` | voci del menu |
| `challenges-badge` | numero di sfide in attesa accanto a "Sfide" |
| `current-user` | `@username` dell'utente loggato |
| `logout-button` | Esci |
| `bug-mode-banner` | badge rosso "BUG MODE", visibile solo se i bug sono accesi |
| `page-title` | titolo della pagina |
| `loading` | "Caricamento..." mentre la pagina carica |
| `error-message` | errore generico della pagina |
| `toast` | messaggio temporaneo in basso |
| `type-tag`, `rarity-tag` | etichette di tipo e rarità |

### API

- Tutte sotto `/api`, in JSON.
- Le API protette vogliono l'header `Authorization: Bearer <token>`; senza token rispondono `401` con `code: NOT_AUTHENTICATED`.
- Gli errori del gioco hanno sempre la forma `{"code": "...", "detail": "..."}`. Gli errori di validazione dei dati (422) hanno il formato standard di FastAPI.
- Per svuotare tutto: `POST /api/admin/reset` con il token dell'admin (`professor-oak`).

---

## 1. Login e registrazione — tutti i team

Pagine: `#/login`, `#/register`. **Nessun bug nascosto**: serve a tutti come base.

### Requisiti

| Codice | Requisito |
|---|---|
| AUTH-01 | La registrazione richiede username, password e un Bugmon iniziale (starter) tra Null Pointer, Memory Leak e Div Storto. |
| AUTH-02 | Username: da 3 a 20 caratteri, solo lettere, numeri, `-` e `_`. Fuori da queste regole: `422`. |
| AUTH-03 | Password: da 8 a 64 caratteri. Fuori da queste regole: `422`. |
| AUTH-04 | Lo username è unico: registrarne uno già esistente dà `409 USERNAME_TAKEN`. |
| AUTH-05 | Dopo la registrazione il nuovo allenatore ha 0 punti e nel team c'è solo lo starter, al livello 5. |
| AUTH-06 | Nella pagina, se non si sceglie lo starter compare "Scegli un Bugmon iniziale." e non parte nessuna richiesta. |
| AUTH-07 | Dopo una registrazione riuscita l'utente è già loggato e arriva sulla pagina Team. |
| AUTH-08 | Il login con credenziali giuste restituisce un token JWT valido 120 minuti. Con credenziali sbagliate: `401 INVALID_CREDENTIALS` e nella pagina "Username o password sbagliati.". |
| AUTH-09 | `GET /api/auth/me` restituisce l'allenatore del token. Token mancante, scaduto o falso: `401`. |
| AUTH-10 | Esci cancella la sessione, porta al login e nasconde il menu. |
| AUTH-11 | Le pagine protette (Caccia, Team, Battaglia, Sfide) senza login rimandano al login. Bugdex, Classifica e Leggendario si vedono anche senza login. |
| AUTH-12 | La password non viene mai restituita da nessuna API. |

### API

| Metodo | Endpoint | Body | Risposta |
|---|---|---|---|
| POST | `/api/auth/register` | `{"username", "password", "starter"}` | `201` + allenatore |
| POST | `/api/auth/login` | `{"username", "password"}` | `200` + `{"access_token", "token_type", "expires_in"}` |
| GET | `/api/auth/me` | | `200` + allenatore (`id`, `username`, `role`, `points`, `wins`, `losses`, `team_size`) |

### Locator

| data-testid | Cosa è |
|---|---|
| `login-form`, `login-username`, `login-password`, `login-submit`, `login-error`, `go-register` | pagina login |
| `register-form`, `register-username`, `register-password`, `register-submit`, `register-error`, `go-login` | pagina registrazione |
| `starter-list`, `starter-{slug}` | le tre carte degli starter (`aria-pressed="true"` su quella scelta) |

---

## 2. Bugdex — team Robot Framework

Pagina `#/bugdex`: il catalogo di tutte le specie.

### Requisiti

| Codice | Requisito |
|---|---|
| DEX-01 | Il Bugdex contiene 13 specie, numerate da #001 a #013, con nome, tipo, rarità, statistiche base, descrizione e mosse. |
| DEX-02 | Esiste **una sola** specie leggendaria: Heisenbug. |
| DEX-03 | Una specie si legge per numero (`/api/bugdex/5`) o per slug (`/api/bugdex/race-condition`); i due risultati sono identici. Una specie inesistente dà `404 SPECIES_NOT_FOUND`. |
| DEX-04 | Filtri `?type=` e `?rarity=`, anche insieme. Un valore non valido dà `422`. |
| DEX-05 | La tabella dei tipi (`/api/types/chart` e `/api/types/effectiveness`) deve corrispondere **esattamente** a quella in REGOLE_DEL_GIOCO.md, per tutte le 36 combinazioni. Gli stessi moltiplicatori si applicano nei danni in battaglia. |
| DEX-06 | Nella pagina, la ricerca per nome non distingue maiuscole e minuscole; il contatore mostra "N di 13 Bugmon"; senza risultati compare "Nessun Bugmon trovato.". |
| DEX-07 | Nella pagina, il filtro per tipo mostra solo le specie di quel tipo e si combina con la ricerca. |

### API

| Metodo | Endpoint | Note |
|---|---|---|
| GET | `/api/bugdex` | `?type=LOGIC\|MEMORY\|CONCURRENCY\|NETWORK\|UI\|CHAOS`, `?rarity=COMMON\|UNCOMMON\|RARE\|LEGENDARY` |
| GET | `/api/bugdex/{id o slug}` | |
| GET | `/api/types` | elenco dei tipi |
| GET | `/api/types/chart` | tabella completa attaccante → difensore → moltiplicatore |
| GET | `/api/types/effectiveness?attacker=X&defender=Y` | `{"attacker", "defender", "multiplier"}` |

### Locator

| data-testid | Cosa è |
|---|---|
| `bugdex-search`, `bugdex-type-filter`, `bugdex-count`, `bugdex-grid`, `bugdex-empty` | ricerca, filtro, contatore, griglia, nessun risultato |
| `bugdex-card-{slug}` | carta di una specie |
| dentro la carta: `dex-number`, `bugmon-name`, `bugmon-description`, `base-stats`, `stat-hp`, `stat-attack`, `stat-defense`, `stat-speed`, `move-list`, `move-{id}`, `sprite-{slug}` | dettagli |

---

## 3. Caccia — team Robot Framework

Pagina `#/hunt`: si cerca un Bugmon selvatico e si prova a catturarlo.

### Requisiti

| Codice | Requisito |
|---|---|
| HUNT-01 | `POST /api/encounters` crea un incontro con un Bugmon selvatico di livello tra 3 e 15. Il leggendario non compare mai. |
| HUNT-02 | Con lo stesso `seed` esce sempre la stessa specie allo stesso livello, per qualunque allenatore. Senza `seed` il server ne genera uno e lo restituisce. |
| HUNT-03 | Ogni incontro ha **3 tentativi**. Dopo il terzo tentativo fallito lo stato diventa `FLED` e `attempts_left` è 0. |
| HUNT-04 | Un incontro chiuso (`CAUGHT` o `FLED`) non accetta altri lanci: `409 ENCOUNTER_CLOSED`. |
| HUNT-05 | Strumenti: `net` e `debugger`. La probabilità di cattura segue la formula in REGOLE_DEL_GIOCO.md e la risposta dell'incontro la riporta in `catch_chance`. Uno strumento diverso dà `422`. |
| HUNT-06 | Una cattura riuscita mette il Bugmon nel team, al livello dell'incontro, e dà **10 punti**. |
| HUNT-07 | Con il team pieno (6 Bugmon) il lancio viene rifiutato con `409 TEAM_FULL` e non consuma il tentativo. |
| HUNT-08 | **Un incontro appartiene solo a chi l'ha generato.** Per un altro allenatore non esiste: lettura e lanci rispondono `404 ENCOUNTER_NOT_FOUND`. |
| HUNT-09 | Nella pagina, durante un lancio i pulsanti Rete e Debugger sono disabilitati: un doppio clic conta come un solo tentativo. A incontro chiuso restano disabilitati. |
| HUNT-10 | Nella pagina sono visibili nome, livello, tipo, rarità, percentuale di cattura per strumento, tentativi rimasti e seed usato. |

### API

| Metodo | Endpoint | Body | Risposta |
|---|---|---|---|
| POST | `/api/encounters` | `{"seed": "facoltativo"}` | `201` + incontro (`id`, `species`, `level`, `seed`, `status`, `attempts`, `attempts_left`, `catch_chance`) |
| GET | `/api/encounters/{id}` | | incontro |
| POST | `/api/encounters/{id}/catch` | `{"ball": "net" \| "debugger"}` | `{"caught", "status", "attempts_left", "message", "bugmon"}` |

### Locator

| data-testid | Cosa è |
|---|---|
| `start-encounter`, `encounter-seed` | pulsante "Cerca nell'erba alta" e campo seed |
| `encounter-stage` | riquadro dell'incontro; l'attributo `data-status` vale `OPEN`, `CAUGHT` o `FLED` |
| `encounter-art`, `encounter-name`, `encounter-level`, `encounter-seed-used` | dati del Bugmon |
| `catch-net`, `catch-debugger` | pulsanti di lancio (con la percentuale) |
| `catch-message`, `attempts-left` | esito dell'ultimo lancio e tentativi rimasti |

---

## 4. Team e battaglia — team Playwright

Pagine `#/team` e `#/battle/{id}`.

### Requisiti del team

| Codice | Requisito |
|---|---|
| TEAM-01 | Il team ha al massimo 6 Bugmon; la pagina mostra "N / 6 Bugmon" e il record "P punti · V vittorie · S sconfitte". |
| TEAM-02 | Ogni carta mostra nome (o soprannome), specie, livello, tipo, rarità, barra XP e statistiche al livello attuale. |
| TEAM-03 | Si può dare un soprannome (max 32 caratteri). Salvare un soprannome vuoto o di soli spazi lo toglie e torna il nome della specie. |
| TEAM-04 | "Libera" chiede conferma; "No" annulla senza cambiare nulla, "Sì, liberalo" toglie il Bugmon dal team. |
| TEAM-05 | L'ultimo Bugmon rimasto non si può liberare: `409 LAST_BUGMON` e un messaggio di errore. |
| TEAM-06 | Un allenatore vede, rinomina, libera e usa in battaglia solo i propri Bugmon (per gli altri: `404 BUGMON_NOT_FOUND`). |

### Requisiti della battaglia

| Codice | Requisito |
|---|---|
| BAT-01 | "Combatti" su una carta avvia una battaglia contro un selvatico e apre `#/battle/{id}`. Entrambi partono con gli HP al massimo. |
| BAT-02 | Il pulsante di ogni mossa mostra nome, tipo, **POT** (potenza della mossa, *non* il danno) e **PREC** (probabilità di colpire in %). |
| BAT-03 | A ogni turno agiscono entrambi, prima il più veloce. Il registro mostra ogni colpo: chi attacca, mossa, danni, ed eventualmente "Brutto colpo!", "È superefficace!", "Non è molto efficace...", oppure "manca il bersaglio". |
| BAT-04 | **Gli HP mostrati vanno sempre da 0 al massimo**: il testo `HP x / y` non mostra mai numeri negativi e la barra non esce dallo 0–100%. I valori della pagina coincidono con quelli restituiti dall'API. |
| BAT-05 | A 0 HP la battaglia finisce: "Vittoria! +40 XP" oppure "Sconfitta...", i pulsanti delle mosse spariscono e compare "Torna al team". |
| BAT-06 | Una vittoria dà 25 punti all'allenatore e 40 XP al Bugmon; ogni 100 XP il Bugmon sale di livello. |
| BAT-07 | Una battaglia si può riaprire dal suo URL e mostra lo stato in cui era rimasta. |
| BAT-08 | Durante un turno i pulsanti delle mosse sono disabilitati. |

### API

| Metodo | Endpoint | Body |
|---|---|---|
| GET | `/api/team`, `/api/team/{id}` | |
| PATCH | `/api/team/{id}` | `{"nickname": "..."}` |
| DELETE | `/api/team/{id}` | |
| POST | `/api/battles` | `{"bugmon_id", "seed": "facoltativo"}` |
| GET | `/api/battles/{id}` | |
| POST | `/api/battles/{id}/turn` | `{"move": "id-mossa"}` |

### Locator

| data-testid | Cosa è |
|---|---|
| `team-count`, `trainer-record`, `team-grid` | intestazione e griglia |
| `team-card-{id}` | carta di un Bugmon (attributo `data-species` = slug) |
| dentro la carta: `bugmon-name`, `bugmon-level`, `xp-bar`, `stats`, `stat-hp`, `stat-attack`, `stat-defense`, `stat-speed` | dati |
| dentro la carta: `nickname-form`, `nickname-input`, `nickname-save` | soprannome |
| dentro la carta: `battle-button`, `release-button`, `release-confirm`, `release-yes`, `release-no` | azioni |
| `battle` | contenitore della battaglia; `data-status` vale `ONGOING`, `WON` o `LOST` |
| `arena`, `fighter-{side}`, `art-{side}`, `name-{side}` | combattenti (`side` = `player` o `enemy`) |
| `hp-bar-{side}`, `hp-text-{side}` | barra (con `aria-valuenow` = HP mostrati) e testo degli HP |
| `move-buttons`, `move-{id}`, `move-meta`, `move-legend` | pulsanti delle mosse, dettagli POT/PREC, legenda |
| `battle-turn`, `battle-log`, `log-entry` | numero del turno e registro |
| `battle-result`, `back-to-team` | esito finale |

---

## 5. Sfide — team Playwright

Pagina `#/challenges`: battaglie tra due allenatori veri.

### Requisiti

| Codice | Requisito |
|---|---|
| CHAL-01 | Si sfida un altro allenatore scrivendo il suo username e scegliendo un proprio Bugmon. Messaggio: "Sfida inviata a X.". |
| CHAL-02 | **Un clic = una sfida.** Mentre la sfida viene inviata il pulsante "Sfida!" è disabilitato: un doppio clic non crea due sfide. |
| CHAL-03 | Non si può sfidare se stessi (`422 SELF_CHALLENGE`) né un utente che non esiste (`404 TRAINER_NOT_FOUND`). |
| CHAL-04 | Lo sfidato vede la sfida comparire **da sola**, senza ricaricare (la pagina si aggiorna ogni 3 secondi), e il numero accanto a "Sfide" nel menu. |
| CHAL-05 | Solo lo sfidato può accettare (scegliendo un suo Bugmon) o rifiutare. Accettando, la battaglia viene simulata subito: stato `DONE`. Rifiutando: `DECLINED`. |
| CHAL-06 | **Sfidante e sfidato vedono lo stesso vincitore e lo stesso numero di turni**, e coincidono con quelli dell'API. |
| CHAL-07 | Il vincitore prende 1 vittoria e 25 punti, il perdente 1 sconfitta. |
| CHAL-08 | Una sfida già conclusa non si può accettare né rifiutare di nuovo: `409 CHALLENGE_CLOSED`. |

### API

| Metodo | Endpoint | Body / parametri |
|---|---|---|
| POST | `/api/challenges` | `{"opponent": "username", "bugmon_id"}` |
| GET | `/api/challenges` | `?role=incoming\|outgoing\|all`, `?status_filter=PENDING\|DONE\|DECLINED` |
| GET | `/api/challenges/{id}` | |
| POST | `/api/challenges/{id}/accept` | `{"bugmon_id"}` |
| POST | `/api/challenges/{id}/decline` | |

### Locator

| data-testid | Cosa è |
|---|---|
| `challenge-form`, `challenge-opponent`, `challenge-bugmon`, `send-challenge` | modulo per sfidare |
| `challenge-list`, `no-challenges` | elenco delle sfide |
| `challenge-{id}` | riga di una sfida (attributo `data-status`) |
| dentro la riga: `challenge-players`, `challenge-status`, `challenge-winner` | "A vs B", stato, "Vince X in N turni" |
| dentro la riga: `accept-bugmon`, `accept-challenge`, `decline-challenge` | per lo sfidato |

Consiglio: per CHAL-04 e CHAL-06 servono **due browser aperti insieme** (due `browser.newContext()` in Playwright), uno per allenatore.

---

## 6. Classifica — team k6 + JMeter

Pagina `#/leaderboard`.

### Requisiti funzionali

| Codice | Requisito |
|---|---|
| LB-01 | `GET /api/leaderboard?limit=N` (N da 1 a 50, default 10) restituisce gli N allenatori migliori. Pubblica, senza token. |
| LB-02 | Ordine: punti (dal più alto), poi vittorie, poi username in ordine alfabetico. L'admin non compare. |
| LB-03 | Ogni riga: `rank` (da 1), `username`, `points`, `wins`, `caught` (Bugmon nel team). |
| LB-04 | Nella pagina si sceglie Top 10, 20 o 50. |

### Requisiti di prestazione

| Codice | Requisito |
|---|---|
| LB-P1 | Con **30 utenti contemporanei** che chiedono la classifica di continuo: **0 errori** (nessuna risposta 5xx). |
| LB-P2 | Tempo di risposta p95 **sotto 300 ms** con 30 utenti contemporanei. |
| LB-P3 | Il tempo di risposta resta **stabile nel tempo**: dopo 2000 richieste non deve essere peggiorato più del 20% rispetto alle prime 100. |

### Locator

| data-testid | Cosa è |
|---|---|
| `leaderboard-limit`, `leaderboard-table`, `leaderboard-rows` | selettore Top N e tabella |
| `leaderboard-row-{rank}` | riga; dentro: `rank`, `username`, `points`, `wins`, `caught` |

---

## 7. Leggendario — team k6 + JMeter

Pagina `#/legendary`.

### Requisiti funzionali

| Codice | Requisito |
|---|---|
| LEG-01 | Heisenbug è unico in tutto il server. `GET /api/legendary` dice se è libero (`available`) e chi lo possiede (`owner`). |
| LEG-02 | `POST /api/legendary/catch`: il primo che arriva lo cattura (`201`, livello 40, **100 punti**); tutti gli altri ricevono `409 ALREADY_CLAIMED`. |
| LEG-03 | Con il team pieno: `409 TEAM_FULL`. |
| LEG-04 | `POST /api/admin/reset` lo rimette in libertà. |

### Requisiti di concorrenza e prestazione

| Codice | Requisito |
|---|---|
| LEG-P1 | **Anche con 200 allenatori che provano nello stesso istante, esattamente una richiesta riceve `201`** e tutte le altre `409`. Alla fine esiste un solo Heisenbug in tutto il server. |
| LEG-P2 | `POST /api/legendary/catch` risponde in meno di 1 secondo anche con 200 richieste contemporanee. |

Scenario consigliato: `setup` → login dell'admin e `POST /api/admin/reset` → registrazione e login di N allenatori → tutti chiamano `/api/legendary/catch` insieme (in k6: executor `per-vu-iterations` con 1 iterazione per VU; in JMeter: Synchronizing Timer) → si contano le risposte `201`.

⚠️ `admin/reset` cancella tutti gli allenatori: lanciatelo solo quando gli altri team non stanno testando, oppure sulla copia locale.

### Locator

| data-testid | Cosa è |
|---|---|
| `legendary-stage`, `legendary-status`, `catch-legendary` | riquadro, stato, pulsante di cattura |

---

## Requisiti di prestazione generali (per tutti gli endpoint)

| Codice | Requisito |
|---|---|
| NFR-01 | Con 30 utenti contemporanei, p95 sotto 500 ms per tutti gli endpoint tranne `/api/battles/predict`. |
| NFR-02 | `/api/battles/predict` con 100 simulazioni: p95 sotto 1,5 s con 10 utenti contemporanei. |
| NFR-03 | Tasso di errore (5xx) sotto l'1% in qualunque test di carico. |

Nota: sull'istanza online gratuita le prestazioni dipendono anche da Render. Per numeri affidabili confrontate con la copia locale.
