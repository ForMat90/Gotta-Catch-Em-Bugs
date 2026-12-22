# Gotta Catch 'Em Bugs 🐛

**Un gioco "cattura e combatti" dove le creature sono bug. È il sito da testare per la gara tra le squadre Robot Framework, Playwright e k6/JMeter.**

🌐 **Online:** https://gotta-catch-em-bugs.onrender.com · 📖 **Swagger:** https://gotta-catch-em-bugs.onrender.com/api/docs · 📜 **Regolamento:** [docs/REGOLAMENTO.md](docs/REGOLAMENTO.md)

Ci si registra con la mail aziendale, si sceglie la squadra e un Bugmon iniziale, si va a caccia, si combatte, si sfidano gli altri allenatori e, ogni giorno dalle 15 alle 16, si prova a catturare il leggendario Heisenbug.

Nel sito sono nascosti **73 bug**: 58 funzionali e visivi e 15 che si vedono solo sotto carico. E poi c'è un bug bonus, ben nascosto. La gara si gioca in due fasi, con un tabellone in tempo reale: tutto è spiegato nel [regolamento](docs/REGOLAMENTO.md) e nelle pagine **Regole** e **Tabellone** del sito.

| Caccia | Battaglia |
|---|---|
| ![Caccia nell'erba alta](docs/img/caccia.png) | ![Battaglia](docs/img/battaglia.png) |

![Tabellone della gara](docs/img/tabellone.png)

## Cosa c'è nel sito

| Menu | Cosa si fa |
|---|---|
| Bugdex | il catalogo dei 13 Bugmon, con ricerca e filtri per tipo e rarità |
| Caccia | incontri selvatici, ovunque o in una zona (un tipo di Bugmon), e catture con Rete o Debugger. Via API (`POST /api/encounters`) si può passare un `seed`: stesso seed e stessa zona, stesso Bugmon allo stesso livello |
| Team | i tuoi Bugmon (massimo 6): soprannome, battaglie (con cambio Bugmon), libera |
| Centro Bugmon | il deposito: trascini i Bugmon tra la squadra (massimo 6) e i rack (30 posti); con la squadra piena le nuove catture arrivano qui |
| Sfide | scegli un allenatore e sfidalo: la tua squadra contro la sua, finché una delle due non ha più Bugmon in piedi. Nell'arena ci sono già una ventina di allenatori. Più le missioni |
| Classifica | punti, vittorie, Bugmon catturati |
| Leggendario | la Caccia all'Heisenbug, ogni giorno dalle 15 alle 16 |
| Regole | le regole con i codici da citare nelle segnalazioni |
| Segnala un bug | segnalazioni della Fase 1 e prove della Fase 2 |
| Tabellone | la classifica della gara in tempo reale e la lista dei bug presi |
| API | link allo Swagger, file YAML, elenco delle chiamate |
| Admin | solo per l'organizzatore: fasi, prove da approvare, bug da annullare, catalogo dei bug, punti del TL, evento |

**Selettori:** ogni elemento interattivo ha un `data-testid`; gli elementi unici hanno anche un `id`, i campi hanno `name` e `<label for>`; carte e righe ripetute hanno attributi `data-id`, `data-status`, `data-type`.

## Avviarlo sul proprio PC

**Con Docker (il modo più semplice, dati salvati in MongoDB):**

```powershell
git clone https://github.com/ForMat90/Gotta-Catch-Em-Bugs.git
cd Gotta-Catch-Em-Bugs
docker compose up -d
```

Apri http://localhost:8000. Lo Swagger è su http://localhost:8000/api/docs. I dati restano nel volume `mongo-data` anche se spegni i container (`docker compose down`); per ripartire da zero: `docker compose down -v`.

**Con Python** (serve Python 3.11 o più recente):

```powershell
pip install -r requirements.txt
python run.py
```

- Se sul PC è installato **MongoDB Community Server** (acceso su `localhost:27017`), `python run.py` lo trova da solo e salva lì i dati. All'avvio la prima riga dice quale database sta usando.
- Senza MongoDB il gioco usa un **database in memoria**: comodo per provare, ma i dati spariscono quando lo spegni.
- Per un MongoDB diverso: `$env:MONGODB_URI="mongodb://..."` prima di `python run.py`.
- Admin locale: `admin@gottacatchembugs.local` / `admin-bugs-2026`. Dal pannello Admin apri la Fase 1 o 2 e apri subito la Caccia all'Heisenbug, senza aspettare le 15.

## Test di carico

- **Si preparano sulla copia locale** (Docker o Python): lì puoi spingere quanto vuoi senza disturbare nessuno. `POST /api/loadtest/trainers` crea fino a 200 allenatori di prova con i loro token, `POST /api/loadtest/cleanup` li cancella, `GET /api/metrics` mostra le richieste in corso per endpoint.
- **Sul sito online si fanno run brevi e leggere**: al massimo **10 utenti virtuali contemporanei**, per non più di **2 minuti**, e prima si **avvisano le altre squadre** (anche le altre stanno giocando lì sopra). Il piano gratuito di Render e di Atlas regge poco: se il sito rallenta o cade, pazienza, si riprova più tardi.
- I bug di carico si vedono sia in locale sia online; online, con 10 utenti, ne emergono solo una parte.

## Il database si testa dalle API

Non c'è accesso diretto a MongoDB, ma tutto quello che il sito salva si può verificare con le API:

- quello che scrivi lo rileggi: catturi un Bugmon e lo ritrovi in `GET /api/team`; `GET /api/auth/me` restituisce anche `bugmon_ids`, l'elenco degli id dei tuoi Bugmon salvato nel database;
- i conteggi devono tornare: `bugmon_ids` e `GET /api/team` hanno lo stesso numero di elementi, punti e vittorie in `GET /api/leaderboard` crescono dopo una battaglia vinta;
- i dati restano: esci, rientra, ricarica la pagina (o riavvia i container in locale) e tutto è ancora lì;
- vincoli: una email si registra una volta sola, un incontro dà al massimo un Bugmon, il team ha al massimo 6 Bugmon (gli altri stanno nel Centro Bugmon).

## Far partire la gara (organizzatore)

L'admin è un utente speciale, creato dal sito al primo avvio. **Non va scritto su GitHub**: email e password si mettono solo nelle impostazioni di Render (variabili `ADMIN_EMAIL` e `ADMIN_PASSWORD`), che non sono pubbliche. Sulla copia locale l'admin è `admin@gottacatchembugs.local` / `admin-bugs-2026`, e va bene così: lì ognuno è padrone della sua copia. Online, se `ADMIN_PASSWORD` manca, l'admin resta bloccato.

L'admin non gioca e non segnala bug: apre e chiude le fasi, controlla le segnalazioni e assegna i punti del TL. Le squadre segnalano dalla pagina "Segnala un bug" e i risultati compaiono da soli nel Tabellone.

1. Dalla normale pagina di login, entra con l'email e la password dell'admin. Nel menu compare la voce **Admin**.
2. Nel riquadro **Gara**, campo **Fase**, scegli **Fase 1 — Caccia libera** e premi **Salva**: da quel momento "Segnala un bug" si attiva per tutti.
3. Durante la Fase 1, nel riquadro **Bug confermati in Fase 1** leggi le segnalazioni accettate in automatico: se una descrizione non corrisponde al bug, premi **Annulla**. Il **Catalogo dei bug** mostra la descrizione ufficiale di ogni bug accanto a chi l'ha trovato.
4. Quando vuoi, passa a **Fase 2 — Automazione**: le prove delle squadre arrivano in **Prove da verificare**, dove premi Approva o Respingi.
5. Alla fine passa a **Gara conclusa** e inserisci nello stesso riquadro i punti del TL (500 in tutto, a blocchi di 50) e il bonus della presentazione finale (fino a 200 per squadra, in base a come va).

## Metterlo online su Render

1. **Database:** su [MongoDB Atlas](https://www.mongodb.com/atlas) crea un cluster **Free**. In *Database Access* crea un utente con password; in *Network Access* aggiungi `0.0.0.0/0` (Render non ha un IP fisso). Poi *Connect → Drivers* e copia la stringa `mongodb+srv://...`, sostituendo la password.
2. **Render:** New → **Blueprint** → scegli questo repository. Render chiede:
   - `MONGODB_URI`: la stringa di Atlas;
   - `ADMIN_EMAIL` e `ADMIN_PASSWORD`: le credenziali dell'organizzatore;
   - `ALLOWED_EMAIL_DOMAIN`: il dominio aziendale (es. `azienda.it`), oppure vuoto per accettare qualsiasi email.
   - `COMPANY_EMAIL_DOMAIN` (predefinito `aesys`): la registrazione accetta qualsiasi email (è un bug da trovare), ma con un'email il cui dominio non contiene questa parola non si gioca: al login compare "Hai scoperto anche questo bug!". Gli account `@loadtest.local` degli script di carico e l'admin passano sempre.
3. Dopo qualche minuto il sito è online. Se l'indirizzo è diverso da quello in cima a questo README, aggiornalo.

A ogni push su `main` Render rifà il deploy.

Da sapere:
- con `MONGODB_URI` impostato i dati sono **persistenti**: restano su Atlas anche quando Render riavvia o rifà il deploy;
- il piano gratuito di Render va in pausa dopo 15 minuti senza visite: la prima apertura ci mette fino a un minuto;
- Atlas gratuito regge circa 100 operazioni al secondo: per questo online si fanno solo run leggere (vedi Test di carico).

## Com'è fatto

```
├─ run.py                     avvia tutto: python run.py
├─ Dockerfile, docker-compose.yml   avvio con Docker (app + MongoDB)
├─ requirements.txt
├─ render.yaml                configurazione per Render
├─ app/
│  ├─ api/src/gotta_bugs/     backend FastAPI + MongoDB
│  │  ├─ game/                Bugdex, mosse, regole di gioco
│  │  ├─ routers/             un file per area (auth, encounters, battles, challenges, contest, admin...)
│  │  └─ rules.py             le regole della pagina Regole
│  └─ web/                    pagina HTML/CSS/JavaScript
└─ docs/
   ├─ REGOLAMENTO.md          il regolamento della gara
   └─ api/                    la specifica OpenAPI in YAML (Postman, Insomnia, Bruno)
```

**Good Game e… Gotta Catch 'Em Bugs! 🐛**
