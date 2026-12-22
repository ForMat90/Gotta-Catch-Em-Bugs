import { api } from "../api.js";
import { h, page } from "../ui.js";
import { rulebook } from "./auth.js";

function ruleList(rules) {
  return h("ul", { class: "rules" }, rules.map((r) => h("li", { class: "rule", id: `rule-${r.code}`, testid: `rule-${r.code}` },
    h("code", { class: "rule-code" }, r.code), " ", r.text)));
}

export async function rulesView() {
  const [data, contest] = await Promise.all([api("/rules"), api("/contest")]);
  return page("rules", "Regole",
    h("div", { class: "card phase-banner", id: "phase-banner", testid: "phase-banner", "data-phase": contest.phase }, `🏁 ${contest.phase_label}`),
    // The same rulebook as on the login page, so it is always at hand.
    h("details", { class: "card rules-book", id: "rules-rulebook", testid: "rules-rulebook" },
      h("summary", {}, "🐛 Il regolamento della gara (squadre, fasi, Heisenbug, fair play)"), rulebook()),
    h("p", { class: "muted" }, "Un bug si segnala indicando la sezione in cui l'hai trovato e la regola che viola. Le regole generali valgono in tutte le sezioni."),
    h("section", { class: "card" }, h("h2", {}, "Regole generali (tutte le sezioni)"), ruleList(data.general)),
    data.sections.filter((s) => (data.by_section[s.id] || []).length).map((s) =>
      h("section", { class: "card", id: `rules-${s.id}`, testid: `rules-${s.id}` }, h("h2", {}, `${s.name} · ${s.id}`), ruleList(data.by_section[s.id]))),
    h("section", { class: "card" }, h("h2", {}, "Punteggio"),
      h("ul", {},
        h("li", {}, "Fase 1 — prima segnalazione corretta di un bug funzionale o visivo: +5 punti. Già trovato da un'altra squadra: +3 (una volta per squadra). Già segnalato dalla tua squadra: 0. Segnalazione sbagliata o annullata dal TL (descrizione che non corrisponde al bug): −2."),
        h("li", {}, "🎁 Bug bonus nascosto (non è tra i 37): +20 punti alla prima squadra che lo segnala (+10 alle altre)."),
        h("li", {}, "Fase 2 — test automatico approvato dal TL: +5 (Robot, Playwright) o +10 per i bug di carico (k6 / JMeter). Nella pagina Automazione trovate i bug della vostra squadra: scrivete il nome del test accanto al bug; un test respinto si può correggere e rimandare. Si possono aggiungere solo bug che nessuno ha segnalato (−2 se non è un bug)."),
        h("li", {}, "Test di carico: si preparano sulla copia locale; online solo run brevi (massimo 10 utenti virtuali, 2 minuti), avvisando le altre squadre."),
        h("li", {}, "Giudizio del TL: 500 punti da distribuire tra le squadre, a blocchi di 50."),
        h("li", {}, "Bonus presentazione finale: fino a 200 punti per squadra, se la presentazione va a buon fine ed è fatta bene."))));
}
