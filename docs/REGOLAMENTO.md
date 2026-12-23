# 🐛 Gotta Catch 'Em Bugs — il regolamento

**Signore e signori tester, benvenuti nell'arena!** Questo sito è pieno di bug, messi lì apposta. Il vostro compito è stanarli.

## Le squadre

3 squadre: **Robot Framework**, **Playwright** e **k6 / JMeter**. Ci si registra con la **mail aziendale** e si sceglie la propria squadra.

## Fase 1 — Caccia libera (manuale, tutti contro tutti)

- Si parte dal giorno stabilito dall'organizzatore e si ha tutto il tempo che serve.
- Tutte e tre le squadre, k6/JMeter compreso, esplorano il sito **a mano** e segnalano i bug dalla pagina **Segnala un bug**.
- Ci sono **58 bug funzionali e visivi**, sparsi ovunque, login compreso: 37 dall'inizio e 21 arrivati il 22 dicembre con l'**Emporio Natalizio**.
- La **prima squadra** che segnala correttamente un bug prende **5 punti**; ogni altra squadra che lo segnala dopo prende **3 punti** (una volta per squadra). Se la stessa squadra lo segnala di nuovo: 0.
- Una segnalazione sbagliata costa **2 punti**: niente tiri alla cieca.
- Un bug si segnala indicando la **sezione** in cui l'hai trovato e la **regola** che viola (pagina **Regole**).
- Il sito controlla subito sezione e regola; il TL legge titolo e passi. Se la descrizione non corrisponde al bug, il TL **annulla** la segnalazione: −2 punti e il bug torna libero per le altre squadre.

### 🎁 Il bug bonus

Da qualche parte si nasconde un **bug bonus**, che non è tra i 58. La prima squadra che lo segnala prende **20 punti** (le altre **10 punti**). Nessuno vi dirà dov'è.

### 🎄 L'Emporio Natalizio

Dal 22 dicembre c'è la pagina **Emporio**: tre negozi, un armadio per vestire i Bugmon e i traguardi. Si paga in **Bug Coin**, che non sono punti della gara: si ricevono alla prima entrata di ogni giorno (150 di benvenuto la prima volta, poi 20 al giorno, più un premio per le vittorie e per i traguardi raggiunti). Anche l'Emporio è pieno di bug, e si segnalano come gli altri, con le sezioni **Emporio · Bottega**, **Emporio · Armadio** ed **Emporio · Traguardi**. Se il bug lo richiede, nella segnalazione c'è anche il campo **Codice**.

## Fase 2 — Automazione (ognuno con il suo strumento)

- **Robot Framework e Playwright**: ogni bug funzionale o visivo dimostrato con un **test automatico che fallisce** vale **+5 punti**. Ogni squadra automatizza **i bug che ha trovato lei** nella Fase 1.
- **k6 / JMeter**: i **20 bug di carico** (5 sono nell'Emporio) si trovano solo con gli script e valgono **10 punti** l'uno.
- I test stanno nella **repo della squadra** su [AesysBlue](https://github.com/AesysBlue).
- Nel sito, la pagina **Segnala un bug** in Fase 2 diventa **Automazione** e mostra la **lista dei bug che la vostra squadra ha trovato nella Fase 1**. Ognuno vede solo i suoi. Non dovete risegnalare niente: accanto a ogni bug scrivete il **nome del test** che lo dimostra e premete **Invia**.
- In fondo alla stessa pagina si possono aggiungere **solo bug che nessuna squadra ha segnalato nella Fase 1** (per esempio un bug di carico trovato con gli script), scegliendo sezione e regola. Un bug trovato da un'altra squadra non vale (0 punti); se sezione e regola non nascondono un bug costa **2 punti**.
- Il TL apre la repo, controlla che il test esista, giri nella pipeline e fallisca proprio per quel bug, poi lo **approva** (i punti arrivano da soli) o lo **respinge**: un test respinto si può correggere e rimandare.
- Mettete il codice della regola nel nome del test, per esempio `[XXX-00] descrizione`: così il TL lo trova subito.
- Da questa fase il **codice del sito è disponibile**, per il debug e per la copia locale.

## Il giudizio del Tech Lead

Il TL valuta organizzazione del codice, pipeline e report e distribuisce **500 punti** tra le squadre, a blocchi di 50. Il suo giudizio può confermare la classifica… **oppure ribaltarla.**

**Ma attenzione: nulla è ancora perduto!** C'è un **bonus fino a 200 punti** per la presentazione finale di ogni squadra: li prende chi porta una presentazione chiara, ben fatta e che va a buon fine.

## ⚡ Caccia all'Heisenbug

Ogni giorno in tre finestre: **10:30–11:00, 14:00–14:30 e 16:30–17:00** (ora italiana). In ogni finestra un tentativo a testa e uno solo lo cattura; chi l'ha già catturato non può riprenderlo, così tutti hanno una possibilità. O almeno, così dovrebbe essere…

## Fair play

1. Un bug è valido se viola una delle **Regole** o se è evidente a chiunque.
2. I test di carico si preparano sulla **copia locale**. Sul sito online solo run brevi e leggere (massimo **10 utenti virtuali**, massimo **2 minuti**), avvisando prima le altre squadre. Se il sito non regge, pazienza.
3. Non si cancellano i dati degli altri giocatori di proposito.
4. Ogni segnalazione ha i passi per riprodurla e, nella Fase 2, il test che la dimostra. Puoi allegare uno screenshot (anche incollandolo con Ctrl+V): aiuta il TL a capire subito il bug.
5. Niente soffiate tra squadre.
6. In caso di dubbio decide l'organizzatore, e la sua parola è definitiva.

## Punteggio in breve

| Cosa | Punti |
|---|---|
| Fase 1: primo a segnalare un bug funzionale o visivo | +5 |
| Fase 1: stesso bug, segnalato dopo da un'altra squadra | +3 |
| Fase 1: segnalazione sbagliata o annullata dal TL | −2 |
| Fase 1: bug bonus nascosto (primo a segnalarlo / altre squadre) | +20 / +10 |
| Fase 2: prova automatica approvata (Robot, Playwright) | +5 |
| Fase 2: bug di carico con script approvato (k6/JMeter) | +10 |
| Giudizio del TL | 500 da dividere, a blocchi di 50 |
| Presentazione finale | bonus fino a 200 |

Il **Tabellone** si aggiorna in tempo reale.

📖 Le API sono nello **Swagger**: link "API docs" in fondo a ogni pagina, oppure voce **API** nel menu. Il file YAML è in `docs/api/`.

**Good Game e… Gotta Catch 'Em Bugs! 🐛**
