import { session } from "./api.js";
import { h, toast } from "./ui.js";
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
];

let cleanup = null;

async function render() {
  const hash = window.location.hash || (session.token ? "#/hunt" : "#/login");
  const route = routes.find((r) => r.path.test(hash));
  if (!route) { window.location.hash = session.token ? "#/hunt" : "#/login"; return; }
  if (!route.public && !session.token) { window.location.hash = "#/login"; return; }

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

function updateChrome(hash) {
  const logged = Boolean(session.token);
  document.getElementById("main-nav").hidden = !logged;
  document.getElementById("logout-button").hidden = !logged;
  document.getElementById("nav-admin").hidden = session.role !== "admin";
  document.getElementById("current-user").textContent = logged ? session.email : "";
  const linked = { "#/leaderboard": "#/legendary", "#/legendary": "#/leaderboard" };
  document.querySelectorAll(".nav-link").forEach((a) => a.classList.toggle("active", [hash, linked[hash]].includes(a.getAttribute("href"))));
}

document.getElementById("logout-button").addEventListener("click", () => {
  session.clear();
  toast("A presto, allenatore!");
  window.location.hash = "#/login";
});

window.addEventListener("hashchange", render);

// A session saved in the browser may belong to a user that no longer exists (e.g. a new database):
// check it once at startup, before drawing any page. A 401 clears it and goes to the login.
(async () => {
  if (session.token) {
    try {
      const res = await fetch("/api/auth/session", { headers: { Authorization: `Bearer ${session.token}` } });
      if (res.status === 401) { session.clear(); window.location.hash = "#/login"; }
    } catch { /* offline: keep the session */ }
  }
  render();
})();
