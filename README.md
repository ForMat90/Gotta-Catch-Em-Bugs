# Gotta Catch 'Em Bugs 🐛

**Un gioco "cattura e combatti" dove le creature sono bug. È il sito da testare per la gara tra le squadre Robot Framework, Playwright e k6/JMeter.**

🌐 **Online:** https://gotta-catch-em-bugs.onrender.com · 📖 **Swagger:** https://gotta-catch-em-bugs.onrender.com/api/docs · 📜 **Regolamento:** [docs/REGOLAMENTO.md](docs/REGOLAMENTO.md)

Ci si registra con la mail aziendale, si sceglie la squadra e un Bugmon iniziale, si va a caccia, si combatte, si sfidano gli altri allenatori e, ogni giorno dalle 15 alle 16, si prova a catturare il leggendario Heisenbug.

Nel sito sono nascosti **45 bug**: 30 funzionali e visivi e 15 che si vedono solo sotto carico. La gara si gioca in due fasi, con un tabellone in tempo reale: tutto è spiegato nel [regolamento](docs/REGOLAMENTO.md) e nelle pagine **Regole** e **Tabellone** del sito.

## Cosa c'è nel sito

| Menu | Cosa si fa |
|---|---|
| Bugdex | il catalogo dei 13 Bugmon, con ricerca e filtro per tipo |
| Caccia | incontri selvatici (con `seed` per ripeterli) e catture con Rete o Debugger |
| Team | i tuoi Bugmon (massimo 6): soprannome, battaglie, libera |
| Sfide | sfide agli altri allenatori (contro la loro squadra attuale) e missioni |
| Classifica | punti, vittorie, Bugmon catturati |
| Leggendario | la Caccia all'Heisenbug, ogni giorno dalle 15 alle 16 |
| Regole | le regole con i codici da citare nelle segnalazioni |
| Segnala un bug | segnalazioni della Fase 1 e prove della Fase 2 |
| Tabellone | la classifica della gara, in tempo reale |
| API | link allo Swagger, file YAML, elenco delle chiamate |
| Admin | solo per l'organizzatore: fasi, prove da approvare, punti del TL, evento |

**Selettori:** ogni elemento interattivo ha un `data-testid`; gli elementi unici hanno anche un `id`, i campi hanno `name` e `<label for>`; carte e righe ripetute hanno attributi `data-id`, `data-status`, `data-type`.

## Avviarlo sul proprio PC

Serve Python 3.11 o più recente.

```powershell
git clone https://github.com/ForMat90/Gotta-Catch-Em-Bugs.git
cd Gotta-Catch-Em-Bugs
pip install -r requirements.txt
python run.py
```

Apri http://localhost:8000. Lo Swagger è su http://localhost:8000/api/docs.

- Senza `MONGODB_URI` il gioco usa un **database in memoria**: comodo per i test, ma i dati spariscono quando lo spegni.
- Per tenere i dati usa un MongoDB: `set MONGODB_URI=mongodb://localhost:27017` (PowerShell: `$env:MONGODB_URI="..."`) prima di `python run.py`.
- Admin locale: `admin@gottacatchembugs.local` / `admin-bugs-2026`. Dal pannello Admin puoi aprire la Fase 1 o 2 e aprire subito la Caccia all'Heisenbug, senza aspettare le 15.

**Test di carico:** si fanno qui, sulla copia locale. `POST /api/loadtest/trainers` crea in un colpo fino a 200 allenatori di prova con i loro token, `POST /api/loadtest/cleanup` li cancella, `GET /api/metrics` mostra le richieste in corso per endpoint.

## Metterlo online su Render

1. **Database:** su [MongoDB Atlas](https://www.mongodb.com/atlas) crea un cluster **Free**. In *Database Access* crea un utente con password; in *Network Access* aggiungi `0.0.0.0/0` (Render non ha un IP fisso). Poi *Connect → Drivers* e copia la stringa `mongodb+srv://...`, sostituendo la password.
2. **Render:** New → **Blueprint** → scegli questo repository. Render chiede:
   - `MONGODB_URI`: la stringa di Atlas;
   - `ADMIN_EMAIL` e `ADMIN_PASSWORD`: le credenziali dell'organizzatore;
   - `ALLOWED_EMAIL_DOMAIN`: il dominio aziendale (es. `azienda.it`), oppure vuoto per accettare qualsiasi email.
3. Dopo qualche minuto il sito è online. Se l'indirizzo è diverso da quello in cima a questo README, aggiornalo.

A ogni push su `main` Render rifà il deploy.

Da sapere:
- il piano gratuito di Render va in pausa dopo 15 minuti senza visite: la prima apertura ci mette fino a un minuto;
- Atlas gratuito regge circa 100 operazioni al secondo: per questo i test di carico vanno fatti sulla copia locale.

## Com'è fatto

```
├─ run.py                     avvia tutto: python run.py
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
