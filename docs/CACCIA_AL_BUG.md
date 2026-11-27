# Caccia al bug 🐛

Nel gioco ci sono **9 bug nascosti di proposito: 3 per team**, nei 2 menu di ciascun team. Il login non ne contiene.

Con `BUG_MODE=false` il gioco rispetta alla lettera le [specifiche](SPECIFICHE.md). Con `BUG_MODE=true`, com'è online, i bug sono accesi.

## Chi cerca cosa

| Team | Menu | Dove guardare (indizi) |
|---|---|---|
| Python + Robot Framework | Bugdex, Caccia | `type-chart` · `catch-attempts` · `encounter-ownership` |
| Playwright + JavaScript | Team (e Battaglia), Sfide | `hp-display` · `challenge-double-submit` · `challenge-winner-view` |
| k6 + JMeter | Classifica, Leggendario | `legendary-race` · `leaderboard-slowdown` · `leaderboard-overload` |

I nomi sono indizi, non soluzioni. Ogni bug viola almeno un requisito delle specifiche: trovatelo e citatelo nel report.

Ogni bug si trova bene con lo strumento del suo team:
- quelli di **Robot** si vedono nelle risposte delle API;
- quelli di **Playwright** solo nella pagina, perché l'API lì risponde giusto;
- quelli di **k6/JMeter** solo con tanti utenti insieme o con tante richieste nel tempo.

## Accendere e spegnere i bug

- **Online (Render):** servizio → **Environment** → `BUG_MODE` = `true` o `false`.
- **In locale:** `set BUG_MODE=true` (PowerShell: `$env:BUG_MODE="true"`) prima di `python run.py`. Per accenderne solo alcuni: `BUGS=type-chart,hp-display`.

Con i bug accesi la pagina mostra il badge rosso **BUG MODE** e `GET /api/config` risponde `"bug_mode": true`.

Un buon test **fallisce con i bug accesi e passa con i bug spenti**. La copia locale serve proprio a verificarlo.

## Punteggio

| Cosa | Punti |
|---|---|
| Bug del proprio team trovato con un test automatico (fallisce con i bug accesi, passa con i bug spenti) | 3 |
| Lo stesso, e il test gira nella pipeline del team | +1 |
| Bug trovato solo a mano, con i passi per riprodurlo | 1 |
| Bug di un altro team trovato con il proprio strumento | 2 |
| Bug *non* seminato ma reale, con un test | 5 |

Il report di ogni bug: titolo, codice del requisito violato, passi, risultato atteso, risultato ottenuto, test che lo dimostra.
