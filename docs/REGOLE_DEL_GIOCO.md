# Regole del gioco: formule e tabelle

Qui ci sono le formule e le tabelle complete del gioco. I requisiti area per area, con i codici, le API e i locator, sono in [SPECIFICHE.md](SPECIFICHE.md).
Se il gioco fa qualcosa di diverso da quello che c'è scritto qui, è un bug.

## Allenatori

- Registrazione con `username`, `password` e `starter`.
  - `username`: da 3 a 20 caratteri, solo lettere, numeri, `-` e `_`. Deve essere unico.
  - `password`: da 8 a 64 caratteri.
  - `starter`: uno tra `null-pointer`, `memory-leak`, `div-storto`. Lo starter entra nel team al livello 5.
- Il login restituisce un JWT valido 120 minuti. Va mandato come `Authorization: Bearer <token>`.
- Esiste un utente admin (`professor-oak`, password in `ADMIN_PASSWORD`) che può fare `POST /api/admin/reset`.

## Team

- Massimo **6** Bugmon. Con il team pieno, catturare restituisce `409 TEAM_FULL`.
- Si può dare un soprannome (max 32 caratteri); un soprannome vuoto o di soli spazi lo cancella.
- Si può liberare un Bugmon (`DELETE /api/team/{id}`), ma **non l'ultimo** (`409 LAST_BUGMON`).
- Un allenatore può vedere, rinominare, liberare e usare in battaglia **solo i propri** Bugmon. Per quelli degli altri la risposta è `404 BUGMON_NOT_FOUND`.

## Livelli ed esperienza

- Livello = livello di partenza + XP / 100 (arrotondato per difetto), massimo 50.
- Ogni vittoria dà **40 XP** al Bugmon che ha combattuto.
- Statistiche a un certo livello:
  - `HP = floor(base_hp * 2 * livello / 100) + livello + 10`
  - `ATK, DEF, SPD = floor(base * 2 * livello / 100) + 5`

## Incontri e catture

- `POST /api/encounters` fa comparire un Bugmon selvatico. Con lo stesso `seed` compare **lo stesso Bugmon allo stesso livello**.
- Livello del selvatico: tra 3 e 15.
- Probabilità di apparire per rarità: Comune 60, Non comune 28, Raro 12. **Il leggendario non compare mai in natura.**
- Ogni incontro ha **3 tentativi**. Dopo il terzo fallimento il Bugmon scappa (`FLED`). Un incontro chiuso risponde `409 ENCOUNTER_CLOSED`.
- Probabilità di cattura = `tasso_rarità × moltiplicatore_strumento × (1 − livello/100)`, al massimo 0,95.
  - Tasso per rarità: Comune 0,70 · Non comune 0,45 · Raro 0,25
  - Strumento: `net` ×1,0 · `debugger` ×1,5
- Ogni cattura vale **10 punti**.

## Il leggendario: Heisenbug

- Ne esiste **uno solo** in tutto il server. `POST /api/legendary/catch`: il primo che arriva lo prende (201, livello 40, **100 punti**), tutti gli altri ricevono `409 ALREADY_CLAIMED`. Vale anche se arrivano tutti nello stesso istante.
- `GET /api/legendary` dice se è libero e chi lo possiede.
- `POST /api/admin/reset` lo rimette in libertà.

## Battaglie contro i selvatici

- `POST /api/battles` con `bugmon_id` (e `seed` facoltativo). Lo stesso seed dà lo stesso avversario.
- Avversario: specie casuale (mai il leggendario), livello del tuo Bugmon ± 2.
- A ogni turno (`POST /api/battles/{id}/turn` con `move`) agiscono entrambi: prima il più veloce (`SPD`); a parità, sorte.
- Si possono usare solo le mosse del proprio Bugmon (`422 INVALID_MOVE`).
- **Gli HP non scendono mai sotto 0.** A 0 HP il Bugmon è KO e la battaglia finisce: `WON` o `LOST`. Dopo la fine ogni turno risponde `409 BATTLE_OVER`.
- Vittoria: +1 vittoria e **25 punti** all'allenatore, +40 XP al Bugmon. Sconfitta: +1 sconfitta.

### Danno

```
base   = floor(floor((2 * livello / 5 + 2) * potenza * ATK / DEF) / 50) + 2
danno  = floor(base * efficacia * STAB * critico * casuale)      (minimo 1)
STAB     = 1,5 se la mossa è dello stesso tipo del Bugmon, altrimenti 1
critico  = 1,5 con probabilità 1/16
casuale  = tra 0,85 e 1,0
```

Ogni mossa può mancare il bersaglio in base alla sua precisione.

### Tabella dei tipi

Moltiplicatore di danno quando una mossa di un tipo (riga) colpisce un Bugmon di un tipo (colonna).

| attacca ↓ / difende → | LOGIC | MEMORY | CONCURRENCY | NETWORK | UI | CHAOS |
|---|---|---|---|---|---|---|
| **LOGIC** | 1 | ½ | **2** | 1 | **2** | 1 |
| **MEMORY** | **2** | 1 | ½ | **2** | 1 | 1 |
| **CONCURRENCY** | ½ | **2** | 1 | 1 | 1 | **2** |
| **NETWORK** | 1 | ½ | **2** | 1 | **2** | 1 |
| **UI** | ½ | 1 | 1 | ½ | 1 | **2** |
| **CHAOS** | **2** | 1 | ½ | **2** | ½ | 1 |

## Sfide tra allenatori

- `POST /api/challenges` con `opponent` (username) e `bugmon_id`. Non puoi sfidare te stesso (`422 SELF_CHALLENGE`).
- Solo lo sfidato può accettare (`POST /api/challenges/{id}/accept` con il suo `bugmon_id`) o rifiutare. La battaglia viene simulata subito e il risultato è uguale per entrambi.
- Il vincitore prende 1 vittoria e 25 punti, il suo Bugmon 40 XP.

## Previsione

`POST /api/battles/predict` simula da 1 a 500 battaglie tra due specie e restituisce la percentuale di vittoria. Il tempo di risposta dipende dal numero di simulazioni, **non** da quante previsioni sono state fatte prima.

## Classifica

- `GET /api/leaderboard?limit=N` (N da 1 a 50, default 10) restituisce **esattamente N** allenatori, se ce ne sono almeno N.
- Ordine: punti (decrescente), poi vittorie (decrescente), poi username (alfabetico). L'admin non compare.

## Formato degli errori

Tutti gli errori del gioco hanno la stessa forma:

```json
{ "code": "TEAM_FULL", "detail": "Il team ha già 6 Bugmon: liberane uno prima." }
```

Gli errori di validazione dei dati (422 di FastAPI) hanno invece il formato standard con `detail` come lista.

## Bugdex

| # | Bugmon | slug | Tipo | Rarità | HP | ATK | DEF | SPD | Mosse |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Null Pointer | `null-pointer` | LOGIC | COMMON | 45 | 55 | 40 | 50 | Dereference, Segfault |
| 2 | Off-by-One | `off-by-one` | LOGIC | COMMON | 50 | 48 | 50 | 45 | Plus One, Dereference |
| 3 | Memory Leak | `memory-leak` | MEMORY | UNCOMMON | 70 | 50 | 60 | 30 | Slow Leak, Garbage Dump |
| 4 | Stack Overflow | `stack-overflow` | MEMORY | RARE | 60 | 75 | 45 | 55 | Infinite Recursion, Array Overflow |
| 5 | Race Condition | `race-condition` | CONCURRENCY | RARE | 55 | 70 | 40 | 90 | Data Race, Thread Storm |
| 6 | Deadlock | `deadlock` | CONCURRENCY | UNCOMMON | 80 | 45 | 75 | 15 | Lock Forever, Thread Storm |
| 7 | Flaky Test | `flaky-test` | CHAOS | UNCOMMON | 50 | 60 | 45 | 65 | Retry Rage, Packet Loss |
| 8 | Timeout | `timeout` | NETWORK | COMMON | 55 | 50 | 50 | 20 | Timeout Infinito, Packet Loss |
| 9 | Ghost 404 | `ghost-404` | NETWORK | COMMON | 40 | 52 | 38 | 70 | Ghost Request, Packet Loss |
| 10 | Div Storto | `div-storto` | UI | COMMON | 48 | 45 | 52 | 55 | Misalign, Z-Fight |
| 11 | Z-Index War | `z-index-war` | UI | UNCOMMON | 58 | 62 | 48 | 60 | Z-Fight, Misalign |
| 12 | Works On My Machine | `works-on-my-machine` | CHAOS | RARE | 65 | 72 | 55 | 50 | Funziona sulla mia macchina, Retry Rage |
| 13 | Heisenbug | `heisenbug` | CHAOS | LEGENDARY | 110 | 95 | 85 | 95 | Observe, Quantum Flicker, Data Race |

## Mosse

| id | Mossa | Tipo | Potenza | Precisione |
|---|---|---|---|---|
| `segfault` | Segfault | MEMORY | 70 | 90% |
| `dereference` | Dereference | LOGIC | 50 | 100% |
| `plus-one` | Plus One | LOGIC | 40 | 100% |
| `array-overflow` | Array Overflow | MEMORY | 65 | 85% |
| `leak` | Slow Leak | MEMORY | 45 | 100% |
| `garbage-dump` | Garbage Dump | MEMORY | 80 | 75% |
| `infinite-recursion` | Infinite Recursion | MEMORY | 90 | 70% |
| `data-race` | Data Race | CONCURRENCY | 75 | 85% |
| `lock-forever` | Lock Forever | CONCURRENCY | 60 | 95% |
| `thread-storm` | Thread Storm | CONCURRENCY | 50 | 100% |
| `retry-rage` | Retry Rage | CHAOS | 55 | 90% |
| `works-on-my-machine` | Funziona sulla mia macchina | CHAOS | 85 | 80% |
| `infinite-timeout` | Timeout Infinito | NETWORK | 70 | 85% |
| `packet-loss` | Packet Loss | NETWORK | 45 | 100% |
| `ghost-request` | Ghost Request | NETWORK | 60 | 95% |
| `misalign` | Misalign | UI | 45 | 100% |
| `z-fight` | Z-Fight | UI | 65 | 90% |
| `observe` | Observe | CHAOS | 100 | 60% |
| `quantum-flicker` | Quantum Flicker | CHAOS | 70 | 90% |

