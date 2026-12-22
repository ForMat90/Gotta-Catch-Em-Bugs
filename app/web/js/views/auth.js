import { api, session } from "../api.js";
import { field, h, input, page, select, toast, withEye } from "../ui.js";
import { sprite } from "../sprite.js";

export function rulebook() {
  const hl = (text, cls) => h("strong", { class: cls }, text);
  return h("aside", { class: "card rulebook", id: "rulebook", testid: "rulebook" },
    h("h2", { class: "rulebook-title" }, "🐛 Il regolamento"),
    h("p", { class: "lead" }, "Signore e signori tester, ", hl("benvenuti nell'arena!", "c-lime"),
      " Questo sito è pieno di bug, messi lì apposta. Il vostro compito è stanarli."),
    h("h3", {}, "Le squadre"),
    h("p", {}, "3 squadre: ", hl("Robot Framework", "c-violet"), ", ", hl("Playwright", "c-blue"), " e ",
      hl("k6 / JMeter", "c-pink"), ". Registratevi con la ", hl("mail aziendale", "c-lime"), " e scegliete la vostra squadra."),
    h("h3", {}, "Fase 1 — Caccia libera"),
    h("p", {}, "Tutti contro tutti, anche k6/JMeter: si esplora il sito ", hl("a mano", "c-lime"),
      " e si segnalano i bug dalla pagina ", hl("Segnala un bug", "c-yellow"), ". Ci sono ",
      hl("56 bug funzionali e visivi", "c-blue"), ", sparsi ovunque, login ed Emporio compresi. La prima squadra che ne segnala uno prende ",
      hl("5 punti", "c-lime"), "; le altre squadre che lo trovano dopo prendono ", hl("3 punti", "c-lime"), ". Le segnalazioni sbagliate costano ", hl("2 punti", "c-red"), ": niente tiri alla cieca. ",
      "Il TL legge le segnalazioni: se la descrizione non corrisponde al bug, la annulla."),
    h("p", { class: "docker-tip" }, "🐳 Vuoi il sito sul tuo PC? Scarica il repository ",
      h("a", { href: "https://github.com/ForMat90/Gotta-Catch-Em-Bugs", target: "_blank", rel: "noopener", id: "repo-link" }, "ForMat90/Gotta-Catch-Em-Bugs"),
      " e lancia ", h("code", {}, "docker compose up -d"), ": parte tutto, database compreso, su http://localhost:8000. È la copia su cui preparare i test di carico (dalla Fase 2)."),
    h("p", { class: "bonus-bug" }, "🎁 Da qualche parte si nasconde anche un ", hl("BUG BONUS", "c-yellow"),
      ": la prima squadra che lo segnala prende ", hl("20 punti", "c-lime"), " (le altre ", hl("10 punti", "c-lime"), "). Non è tra i 56 e nessuno vi dirà dov'è."),
    h("h3", {}, "Fase 2 — Automazione"),
    h("p", {}, hl("Robot e Playwright", "c-violet"), ": ogni bug dimostrato con un ", hl("test automatico che fallisce", "c-lime"),
      " vale ", hl("+5 punti", "c-lime"), ". ", hl("k6 / JMeter", "c-pink"), ": i ", hl("15 bug di carico", "c-pink"),
      " si trovano solo con gli script e valgono ", hl("10 punti", "c-lime"), " l'uno. I test stanno nella repo della squadra: nella pagina ", hl("Segnala un bug", "c-yellow"), " (in Fase 2 diventa Automazione)",
      " trovate la lista dei bug che la vostra squadra ha trovato nella Fase 1 e accanto a ognuno scrivete il nome del test che lo dimostra. Il TL lo controlla e lo approva o lo respinge. Potete aggiungere solo bug che nessuno ha segnalato (se non è un bug: −2). Il codice del sito è disponibile da questa fase."),
    h("h3", {}, "Il giudizio del Tech Lead"),
    h("p", {}, "Il TL valuta organizzazione, pipeline e report e distribuisce ", hl("500 punti", "c-yellow"),
      " tra le squadre, a blocchi di 50. Il suo giudizio può confermare la classifica… ", hl("oppure ribaltarla.", "c-red")),
    h("p", { class: "twist" }, "Ma attenzione: ", hl("nulla è ancora perduto!", "c-yellow"),
      " C'è un bonus fino a 200 punti per la presentazione finale di ogni squadra, se va a buon fine ed è fatta bene."),
    h("h3", {}, "⚡ Caccia all'Heisenbug"),
    h("p", {}, "Ogni giorno in tre finestre: ", hl("10:30–11:00, 14:00–14:30 e 16:30–17:00", "c-pink"), ". In ogni finestra un tentativo a testa e uno solo lo cattura (chi l'ha già preso lascia spazio agli altri). O almeno, così dovrebbe essere…"),
    h("h3", {}, "Fair play"),
    h("ul", { class: "fairplay" },
      h("li", {}, "Un bug è valido se viola una delle ", h("a", { href: "#/rules", id: "rulebook-rules-link" }, "Regole"), " o se è evidente a chiunque."),
      h("li", {}, "I test di carico si preparano sulla copia locale. Sul sito online solo run brevi e leggere (massimo 10 utenti virtuali), avvisando prima le altre squadre."),
      h("li", {}, "Non si cancellano i dati degli altri giocatori di proposito."),
      h("li", {}, "Niente soffiate tra squadre. In caso di dubbio decide l'organizzatore.")),
    h("p", { class: "muted" }, "📖 Le API sono nello ", hl("Swagger", "c-lime"), ": link \"API docs\" in fondo a ogni pagina, oppure voce ", hl("API", "c-lime"), " nel menu."),
    h("p", { class: "gg-big" }, "Good Game e… Gotta Catch 'Em Bugs! 🐛"));
}

export function loginView() {
  const email = input("login-email", { type: "email", placeholder: "Password", autocomplete: "username", required: true });
  const password = input("login-password", { type: "password", placeholder: "Email", autocomplete: "current-password", required: true });
  const error = h("p", { class: "error", id: "login-error", testid: "login-error", role: "alert", hidden: true });
  const form = h("form", { class: "card form", id: "login-form", testid: "login-form", novalidate: true },
    field("Email", email),
    field("Password", withEye(password)),
    error,
    h("button", { type: "submit", class: "btn btn-primary", id: "login-submit", testid: "login-submit" }, "Entra"),
    h("p", { class: "muted" }, "Non hai un account? ", h("a", { href: "#/register", id: "go-register", testid: "go-register" }, "Registrati")));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    try {
      const res = await api("/auth/login", { method: "POST", body: { email: email.value, password: password.value } });
      session.save(res.access_token, res.trainer);
      toast(`Bentornato, ${res.trainer.name}!`, "ok");
      window.location.hash = res.trainer.role === "admin" ? "#/admin" : "#/hunt";
    } catch (err) {
      if (err.code === "NOT_COMPANY_EMAIL") return; // the "you found a bug" notice is already on screen
      error.textContent = err.message;
      error.hidden = false;
    }
  });
  return page("login", "Accedi", h("div", { class: "auth-layout" }, form, rulebook()));
}

export async function registerView() {
  const [starters, squads] = await Promise.all([
    Promise.all(["null-pointer", "memory-leak", "div-storto"].map((s) => api(`/bugdex/${s}`))),
    api("/auth/squads"),
  ]);
  let chosen = null;
  const email = input("register-email", { type: "email", placeholder: "nome.cognome@azienda.it", autocomplete: "email", required: true });
  const password = input("register-password", { type: "password", placeholder: "almeno 8 caratteri", autocomplete: "new-password", required: true });
  const name = input("register-name", { placeholder: "come ti vedranno gli altri", maxlength: 20, required: true });
  const squad = select("register-squad", [["", "Scegli la squadra"], ...squads.map((s) => [s.id, s.name])], { required: true });
  const error = h("p", { class: "error", id: "register-error", testid: "register-error", role: "alert", hidden: true });

  const picks = starters.map((s) => {
    const card = h("button", { type: "button", class: "starter", id: `starter-${s.slug}`, testid: `starter-${s.slug}`, "aria-pressed": "false", "data-slug": s.slug },
      sprite(s, { size: 80 }), h("strong", {}, s.name), h("small", {}, s.description));
    card.addEventListener("click", () => {
      chosen = s.slug;
      document.querySelectorAll(".starter").forEach((c) => c.setAttribute("aria-pressed", String(c === card)));
    });
    return card;
  });

  const form = h("form", { class: "card form", id: "register-form", testid: "register-form", novalidate: true },
    field("Email aziendale", email),
    field("Password", withEye(password), "Almeno 8 caratteri."),
    field("Nome visualizzato", name, "Da 3 a 20 caratteri: lettere, numeri, spazi, - e _."),
    field("Squadra", squad),
    h("p", { class: "field-label" }, "Scegli il tuo primo Bugmon"),
    h("div", { class: "starters", id: "starter-list", testid: "starter-list", role: "group", "aria-label": "Bugmon iniziale" }, picks),
    error,
    h("button", { type: "submit", class: "btn btn-primary", id: "register-submit", testid: "register-submit" }, "Inizia l'avventura"),
    h("p", { class: "muted" }, "Hai già un account? ", h("a", { href: "#/login", id: "go-login", testid: "go-login" }, "Accedi")));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    if (!chosen) {
      error.textContent = "Scegli un Bugmon iniziale.";
      error.hidden = false;
      return;
    }
    try {
      await api("/auth/register", { method: "POST", body: { email: email.value, password: password.value, name: name.value, squad: squad.value, starter: chosen } });
      const res = await api("/auth/login", { method: "POST", body: { email: email.value, password: password.value } });
      session.save(res.access_token, res.trainer);
      toast("Benvenuto nel mondo dei bug!", "ok");
      window.location.hash = "#/team";
    } catch (err) {
      if (err.code === "NOT_COMPANY_EMAIL") return; // the "you found a bug" notice is already on screen
      error.textContent = err.message;
      error.hidden = false;
    }
  });
  return page("register", "Accedi", form);
}
