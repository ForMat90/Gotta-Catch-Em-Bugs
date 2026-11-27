# Gotta Catch 'Em Bugs 🐛

**Un gioco "cattura e combatti" dove le creature sono bug. È l'applicazione da testare: ogni team ci costruisce sopra il proprio progetto di test.**

🌐 **Online:** https://gotta-catch-em-bugs.onrender.com · 📖 **API (Swagger):** https://gotta-catch-em-bugs.onrender.com/api/docs

Null Pointer, Race Condition, Flaky Test, Memory Leak, Off-by-One, Heisenbug: li incontri nell'erba alta, li catturi con una **Rete** o con un **Debugger**, li metti in squadra e li fai combattere a colpi di *Segfault*, *Timeout Infinito* e *Funziona sulla mia macchina*.

Sotto il gioco c'è un'applicazione vera da testare:
- **una pagina web** (login, Bugdex, caccia, team, battaglie animate, sfide tra allenatori, classifica), con un `data-testid` su ogni elemento;
- **un'API REST** con login JWT, documentata su `/api/docs`;
- **specifiche per area** in [docs/SPECIFICHE.md](docs/SPECIFICHE.md): requisiti con codice, API e locator di ogni pagina. Tutto ciò che non le rispetta è un bug;
- **formule e tabelle** (danni, catture, tipi, Bugdex) in [docs/REGOLE_DEL_GIOCO.md](docs/REGOLE_DEL_GIOCO.md);
- **casualità controllabile**: con lo stesso `seed` incontri e battaglie sono sempre uguali, quindi si possono verificare;
- **9 bug nascosti apposta, 3 per team**: vedi [docs/CACCIA_AL_BUG.md](docs/CACCIA_AL_BUG.md).

## Chi testa cosa

Il sito ha 6 menu più il login. Ogni team prende 2 menu, con 3 bug nascosti; il login lo testano tutti e non ha bug.

| Area | Team | Bug nascosti |
|---|---|---|
| Login e registrazione | tutti | 0 |
| Bugdex + Caccia | Python + Robot Framework | 3 |
| Team (con la Battaglia) + Sfide | Playwright + JavaScript | 3 |
| Classifica + Leggendario | k6 + JMeter | 3 |

Ogni team crea il proprio progetto (nel proprio spazio) e lo punta all'indirizzo online, oppure alla copia locale. Requisiti, API e locator di ogni area sono in [docs/SPECIFICHE.md](docs/SPECIFICHE.md).

## Avviarlo sul proprio PC

Serve solo Python 3.11 o più recente.

```powershell
git clone https://github.com/AesysBlue/pythonPlaywrightGDB.git
cd pythonPlaywrightGDB
pip install -r requirements.txt
python run.py
```

Apri http://localhost:8000. Le API sono su http://localhost:8000/api e la documentazione su http://localhost:8000/api/docs.

I dati stanno in un file `gotta_bugs.db`: cancellalo per ripartire da zero.

Per accendere i bug seminati anche in locale:

```powershell
set BUG_MODE=true
python run.py
```

(PowerShell: `$env:BUG_MODE="true"`.) In alto nella pagina compare il badge rosso **BUG MODE**.

## Metterlo online su Render

1. Prepara il database (vedi sotto) e tieni a portata di mano la sua connection string.
2. Su [Render](https://render.com) → **New** → **Blueprint** → collega GitHub e scegli questo repository.
3. Render legge `render.yaml` e crea un servizio web, gratuito. Ti chiede `ADMIN_PASSWORD` (scegline una) e `DATABASE_URL` (la connection string).
4. Dopo qualche minuto il gioco è online su `https://gotta-catch-em-bugs.onrender.com`. Se Render assegna un indirizzo diverso, aggiornalo in cima a questo README.

Ad ogni push su `main` Render rifà il deploy da solo.

Da sapere sul piano gratuito:
- dopo circa 15 minuti senza visite il servizio va in pausa e la prima richiesta ci mette fino a un minuto a risvegliarlo;
- il disco del servizio è temporaneo: per questo i dati stanno in un database PostgreSQL esterno e gratuito.

### Il database

Senza `DATABASE_URL` il gioco usa un file SQLite locale: va benissimo sul PC, ma su Render si cancella a ogni riavvio. Online serve un PostgreSQL gratuito e permanente (il Postgres gratuito di Render scade dopo 30 giorni). Le tabelle vengono create da sole al primo avvio.

**Supabase**
1. [supabase.com](https://supabase.com) → **New project**, regione Europa, scegli una password per il database.
2. **Connect** → scheda **Session pooler** → copia la stringa `postgresql://...` e sostituisci `[YOUR-PASSWORD]` con la password.
   Usa il *Session pooler*: la connessione diretta è solo IPv6 e Render non la raggiunge.

**Neon** (in alternativa)
1. [neon.tech](https://neon.tech) → nuovo progetto, regione Europa.
2. **Connect** → copia la connection string `postgresql://...`.

Se la password contiene caratteri speciali (`@`, `#`, `/`, `:`…) nella stringa vanno scritti codificati (es. `@` → `%40`).

Per svuotare i dati prima di una sessione di test: `POST /api/admin/reset` con il token dell'admin.

Online i bug seminati sono **accesi** (`BUG_MODE=true` in `render.yaml`). Per spegnerli: Render → servizio → **Environment** → `BUG_MODE` = `false`.

## Le API in breve

Tutto sotto `/api`.

| Metodo | Endpoint | Auth | Cosa fa |
|---|---|---|---|
| GET | `/health`, `/config` | | stato del servizio, bug mode |
| POST | `/auth/register` | | nuovo allenatore con il suo starter |
| POST | `/auth/login` | | restituisce il JWT |
| GET | `/auth/me` | ✔ | l'allenatore del token |
| GET | `/bugdex`, `/bugdex/{id o slug}` | | catalogo, filtri `?type=` e `?rarity=` |
| GET | `/types`, `/types/chart`, `/types/effectiveness` | | la tabella dei tipi |
| POST | `/encounters`, `/encounters/{id}/catch` | ✔ | incontro selvatico (con `seed`) e cattura (`net` o `debugger`) |
| GET, PATCH, DELETE | `/team`, `/team/{id}` | ✔ | il team: soprannome, libera |
| POST | `/battles`, `/battles/{id}/turn` | ✔ | battaglia a turni contro un selvatico |
| POST | `/battles/predict` | ✔ | probabilità di vittoria con fino a 500 simulazioni |
| GET, POST | `/legendary`, `/legendary/catch` | ✔ | Heisenbug: ne esiste uno solo |
| POST, GET | `/challenges`, `/challenges/{id}/accept`, `/decline` | ✔ | sfide tra allenatori |
| GET | `/leaderboard?limit=` | | classifica |
| POST | `/admin/reset` | admin | cancella gli allenatori e libera il leggendario |

Admin: utente `professor-oak`, password quella scelta su Render (in locale `admin-bugs-2026`).

## Com'è fatto

```
├─ run.py                       avvia tutto: python run.py
├─ requirements.txt
├─ render.yaml                  configurazione per Render
├─ app/
│  ├─ api/src/gotta_bugs/       backend FastAPI (game/ = regole, routers/ = endpoint, bugs.py = i bug seminati)
│  └─ web/                      pagina HTML/CSS/JavaScript
└─ docs/
   ├─ SPECIFICHE.md             requisiti, API e locator per area
   ├─ REGOLE_DEL_GIOCO.md       formule e tabelle
   └─ CACCIA_AL_BUG.md          la gara a chi trova più bug
```
