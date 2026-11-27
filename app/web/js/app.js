import { api, session } from "./api.js";
import { h, toast } from "./ui.js";
import { loginView, registerView } from "./views/auth.js";
import { bugdexView } from "./views/bugdex.js";
import { huntView } from "./views/hunt.js";
import { teamView } from "./views/team.js";
import { battleView } from "./views/battle.js";
import { challengesView } from "./views/challenges.js";
import { leaderboardView } from "./views/leaderboard.js";
import { legendaryView } from "./views/legendary.js";

export const state = { config: { bug_mode: false, web_bugs: [] } };
export const webBug = (name) => state.config.web_bugs.includes(name);

const routes = [
  { path: /^#\/login$/, view: loginView, public: true },
  { path: /^#\/register$/, view: registerView, public: true },
  { path: /^#\/bugdex$/, view: bugdexView, public: true },
  { path: /^#\/hunt$/, view: huntView },
  { path: /^#\/team$/, view: teamView },
  { path: /^#\/battle\/(\d+)$/, view: battleView },
  { path: /^#\/challenges$/, view: challengesView },
  { path: /^#\/leaderboard$/, view: leaderboardView, public: true },
  { path: /^#\/legendary$/, view: legendaryView, public: true },
];

let cleanup = null;

async function render() {
  const hash = window.location.hash || (session.token ? "#/hunt" : "#/login");
  const route = routes.find((r) => r.path.test(hash));
  if (!route) { window.location.hash = "#/bugdex"; return; }
  if (!route.public && !session.token) { window.location.hash = "#/login"; return; }

  if (cleanup) { cleanup(); cleanup = null; }
  updateChrome(hash);
  const view = document.getElementById("view");
  view.replaceChildren(h("p", { class: "loading", testid: "loading" }, "Caricamento..."));
  const params = hash.match(route.path).slice(1);
  try {
    const result = await route.view(...params);
    const node = result.node || result;
    cleanup = result.cleanup || null;
    view.replaceChildren(node);
  } catch (err) {
    view.replaceChildren(h("p", { class: "error", testid: "error-message" }, err.message));
  }
}

function updateChrome(hash) {
  const logged = Boolean(session.token);
  document.querySelector("[data-testid=main-nav]").hidden = !logged;
  document.querySelector("[data-testid=logout-button]").hidden = !logged;
  document.querySelector("[data-testid=current-user]").textContent = logged ? `@${session.user}` : "";
  document.querySelector("[data-testid=bug-mode-banner]").hidden = !state.config.bug_mode;
  document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("active", hash.startsWith(a.getAttribute("href"))));
}

async function pollChallenges() {
  if (!session.token) return;
  try {
    const incoming = await api("/challenges", { query: { role: "incoming", status_filter: "PENDING" } });
    const badge = document.querySelector("[data-testid=challenges-badge]");
    badge.textContent = incoming.length;
    badge.hidden = incoming.length === 0;
  } catch { /* offline or logged out */ }
}

document.querySelector("[data-testid=logout-button]").addEventListener("click", () => {
  session.clear();
  toast("A presto, allenatore!");
  window.location.hash = "#/login";
});

window.addEventListener("hashchange", render);

(async () => {
  try { state.config = await api("/config"); } catch { /* API down: the view will show the error */ }
  await render();
  pollChallenges();
  setInterval(pollChallenges, 5000);
})();
