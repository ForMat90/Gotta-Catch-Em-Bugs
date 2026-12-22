import { session } from "./api.js";
import { h, outsiderNotice, toast } from "./ui.js";
import { loginView, registerView } from "./views/auth.js";
import { bugdexView } from "./views/bugdex.js";
import { huntView } from "./views/hunt.js";
import { teamView } from "./views/team.js";
import { centroView } from "./views/centro.js";
import { battleView } from "./views/battle.js";
import { challengesView } from "./views/challenges.js";
import { leaderboardView } from "./views/leaderboard.js";
import { legendaryView } from "./views/legendary.js";
import { rulesView } from "./views/rules.js";
import { apiView } from "./views/apiref.js";
import { reportView } from "./views/report.js";
import { scoreboardView } from "./views/scoreboard.js";
import { adminView } from "./views/admin.js";
import { emporioView } from "./views/emporio.js";

const routes = [
  { path: /^#\/login$/, view: loginView, public: true },
  { path: /^#\/register$/, view: registerView, public: true },
  { path: /^#\/bugdex$/, view: bugdexView, public: true },
  { path: /^#\/hunt$/, view: huntView },
  { path: /^#\/team$/, view: teamView },
  { path: /^#\/centro$/, view: centroView },
  { path: /^#\/battle\/([0-9a-f]{24})$/, view: battleView },
  { path: /^#\/challenges$/, view: challengesView },
  { path: /^#\/leaderboard$/, view: leaderboardView, public: true },
  { path: /^#\/legendary$/, view: legendaryView },
  { path: /^#\/rules$/, view: rulesView, public: true },
  { path: /^#\/api$/, view: apiView, public: true },
  { path: /^#\/report$/, view: reportView },
  { path: /^#\/scoreboard$/, view: scoreboardView, public: true },
  { path: /^#\/admin$/, view: adminView },
  { path: /^#\/emporio(?:\/(armadio|traguardi|valigeria|cappelleria|sciarperia))?$/, view: emporioView },
];

let cleanup = null;

async function render() {
  const hash = window.location.hash || (session.token ? "#/hunt" : "#/login");
  const route = routes.find((r) => r.path.test(hash));
  if (!route) { window.location.hash = session.token ? "#/hunt" : "#/login"; return; }
  if (!route.public && !session.token) { window.location.hash = "#/login"; return; }
  if (hash === "#/register" && session.token) { // already in: no second account from here
    updateChrome(hash);
    const out = h("button", { type: "button", class: "btn btn-primary", id: "register-logout", testid: "register-logout" }, "Esci");
    out.addEventListener("click", () => document.getElementById("logout-button")?.click());
    document.getElementById("view").replaceChildren(h("section", { class: "card form", id: "register-logged-in", testid: "register-logged-in" },
      h("h1", {}, "Sei già entrato"), h("p", {}, "Per creare un altro account prima esci da questo."), out));
    return;
  }

  if (cleanup) { cleanup(); cleanup = null; }
  updateChrome(hash);
  const view = document.getElementById("view");
  view.replaceChildren(h("p", { class: "loading", id: "loading", testid: "loading" }, "Caricamento..."));
  try {
    const result = await route.view(...hash.match(route.path).slice(1));
    cleanup = result.cleanup || null;
    view.replaceChildren(result.node || result);
  } catch (err) {
    view.replaceChildren(h("p", { class: "error", id: "error-message", testid: "error-message", role: "alert" }, err.message));
  }
}

// The contest phase, shown on every page under the menu (and the report page is called Automazione in Phase 2).
const PHASE_TEXT = {
  0: "🏁 La gara non è ancora iniziata",
  1: "🔍 Fase 1 — Caccia libera: trovate i bug e segnalateli da «Segnala un bug»",
  2: "🤖 Fase 2 — Automazione: scrivete i vostri test nella pagina «Automazione»",
  3: "🏆 Gara conclusa: guardate il Tabellone",
};
let phaseCache = { at: 0, phase: null };
let build = null; // the server build this page was loaded with: after a deploy the page reloads, so old and new code never mix
async function updatePhase() {
  if (Date.now() - phaseCache.at > 20000) {
    try {
      const [contest, health] = await Promise.all([fetch("/api/contest").then((r) => r.json()), fetch("/api/health").then((r) => r.json())]);
      phaseCache = { at: Date.now(), phase: contest.phase, secondBonus: contest.second_bonus };
      if (build && health.build && health.build !== build) { window.location.reload(); return; }
      build = build || health.build;
    } catch { return; }
  }
  const strip = document.getElementById("phase-strip"), p = phaseCache.phase;
  strip.hidden = p === null || p === undefined;
  strip.dataset.phase = p;
  strip.textContent = PHASE_TEXT[p] || "";
  strip.title = "Apri il regolamento";
  document.getElementById("nav-report").textContent = p === 2 ? "Automazione" : "Segnala un bug";
  const news = document.getElementById("news-strip");
  news.hidden = false;
  news.textContent = phaseCache.secondBonus
    ? "🎁 Il bug a sorpresa è già stato trovato, ma ce n'è un altro! Vale sempre 20 punti alla prima squadra che lo segnala (10 alle altre)."
    : "🎄 Novità: è aperto l'Emporio Natalizio! Bug Coin ogni giorno, tre negozi, l'armadio per vestire la squadra e nuovi bug da trovare.";
  news.setAttribute("href", phaseCache.secondBonus ? "#/scoreboard" : "#/emporio");
}

function updateChrome(hash) {
  updatePhase();
  const logged = Boolean(session.token);
  document.getElementById("main-nav").hidden = !logged;
  document.getElementById("logout-button").hidden = !logged;
  document.getElementById("nav-admin").hidden = session.role !== "admin";
  document.getElementById("current-user").textContent = logged ? session.email : "";
  const linked = { "#/leaderboard": "#/legendary", "#/legendary": "#/leaderboard" };
  const here = hash.startsWith("#/emporio") ? "#/emporio" : hash;
  document.querySelectorAll(".nav-link").forEach((a) => a.classList.toggle("active", [here, linked[here]].includes(a.getAttribute("href"))));
}

document.getElementById("logout-button").addEventListener("click", () => {
  session.clear();
  toast("A presto, allenatore!");
  window.location.hash = "#/login";
});

window.addEventListener("hashchange", render);

// Login, logout or another user in another tab: this tab follows, so it never shows one user while acting as another.
window.addEventListener("storage", (e) => {
  if (e.key !== "gceb.session") return;
  if (!session.token) { window.location.hash = "#/login"; render(); } else { window.location.reload(); }
});

// A session saved in the browser may belong to a user that no longer exists (e.g. a new database):
// check it once at startup, before drawing any page. A 401 clears it and goes to the login.
(async () => {
  if (session.token) {
    try {
      const res = await fetch("/api/auth/session", { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.status === 401) { session.clear(); window.location.hash = "#/login"; }
      if (res.ok) fetch("/api/auth/cookie", { method: "POST", headers: { Authorization: `Bearer ${session.token}` } }).catch(() => {});
      if (res.status === 403) { const body = await res.json().catch(() => ({})); if (body.code === "NOT_COMPANY_EMAIL") { session.clear(); window.location.hash = "#/login"; outsiderNotice(body.detail); } }
    } catch { /* offline: keep the session */ }
  }
  render();
})();
