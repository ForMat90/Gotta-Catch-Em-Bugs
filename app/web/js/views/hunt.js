import { api } from "../api.js";
import { errorBox, h, input, page, rarityTag, select, toast, typeTag, RARITY_LABEL, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";
import { createHuntMap } from "./huntmap.js";

export function huntView() {
  const stage = h("div", { class: "card stage", id: "encounter-stage", testid: "encounter-stage" },
    h("p", { class: "muted" }, "L'erba alta si muove... chissà cosa si nasconde nel codice."));
  const zone = select("encounter-zone", [["", "Ovunque"], ...Object.entries(TYPE_LABEL).map(([k, v]) => [k, `Zona ${v}`])], { "aria-label": "Zona di caccia" });
  const seed = input("encounter-seed", { placeholder: "es. test-1", "aria-label": "Seed" });
  const advanced = h("details", { class: "advanced", id: "encounter-advanced", testid: "encounter-advanced" },
    h("summary", {}, "Per i test automatici: seed"),
    h("p", { class: "muted small" }, "Con lo stesso seed (e la stessa zona) esce sempre lo stesso Bugmon, allo stesso livello: utile per ripetere un test. Lascialo vuoto per giocare normalmente."),
    h("label", { for: "encounter-seed", class: "muted small" }, "Seed"), seed);
  const search = h("button", { type: "button", class: "btn btn-primary", id: "start-encounter", testid: "start-encounter" }, "Cerca nell'erba alta");

  // The map only draws: walking into an encounter and pressing the button make the same API call.
  let busy = false;
  const map = createHuntMap({ h, onEncounter: () => start() });
  async function start() {
    if (busy) return;
    busy = true; search.disabled = true;
    stage.dataset.status = ""; stage.dataset.encounterId = "";
    stage.replaceChildren(h("p", { class: "muted" }, "Qualcosa si muove nell'erba…"));
    try {
      const [enc] = await Promise.all([
        api("/encounters", { method: "POST", body: { type: zone.value || null, seed: seed.value.trim() || null } }),
        map.intro(),
      ]);
      if (enc.status === "SWARM") { map.swarm(); drawSwarm(stage, enc); }
      else drawEncounter(stage, enc, map);
    } catch (err) {
      map.close();
      stage.replaceChildren(errorBox(err));
    } finally {
      busy = false; search.disabled = false;
    }
  }
  search.addEventListener("click", start);
  zone.addEventListener("change", () => { map.setZone(zone.value); zone.blur(); });

  return page("hunt", "Caccia",
    h("div", { class: "toolbar" }, h("label", { for: "encounter-zone", class: "muted small" }, "Dove cerchi?"), zone, search,
      h("span", { class: "muted small hunt-keys" }, "Muoviti con W A S D o le frecce, oppure tocca un punto della mappa: nell'erba alta si nascondono i Bugmon.")),
    advanced, map.el, stage);
}

function drawSwarm(stage, enc) {
  stage.dataset.status = "SWARM";
  stage.dataset.encounterId = "";
  const bugs = Array.from({ length: 14 }, (_, i) => h("div", { class: "swarm-bug",
    style: { left: `${3 + i * 6.8}%`, top: `${8 + ((i * 37) % 62)}%`, animationDelay: `${-i * 0.07}s` } },
    sprite({ ...enc.species, color: ["#e11d48", "#f59e0b", "#a855f7", "#22c55e"][i % 4] }, { size: 70 }),
    h("span", { class: "swarm-say" }, "Ci hai beccato!")));
  stage.replaceChildren(h("div", { class: "swarm", id: "swarm", testid: "swarm" }, ...bugs),
    h("h2", { class: "encounter-name", id: "encounter-name", testid: "encounter-name" }, enc.species.name),
    h("p", { class: "message", id: "catch-message", testid: "catch-message" }, enc.message));
}

function drawEncounter(stage, enc, map) {
  let state = enc;
  const message = h("p", { class: "message", id: "catch-message", testid: "catch-message" }, `Un ${enc.species.name} selvatico è apparso!`);
  const attempts = h("p", { class: "muted", id: "attempts-left", testid: "attempts-left" });
  const showAttempts = () => {
    const left = state.attempts_left - state.attempts;
    attempts.textContent = `Tentativi rimasti: ${left}`;
    map.setTries(left);
  };
  const art = h("div", { class: "art", id: "encounter-art", testid: "encounter-art" }, sprite(enc.species, { size: 160 }));
  const pct = { net: enc.catch_chance.net, debugger: enc.catch_chance.net * 1.5 };
  const balls = [["net", "Rete"], ["debugger", "Debugger"]].map(([ball, label]) =>
    h("button", { type: "button", class: "btn btn-primary ball", id: `catch-${ball}`, testid: `catch-${ball}`, "data-ball": ball },
      `${label} (${Math.round(pct[ball] * 100)}%)`));
  const setEnabled = (on) => balls.forEach((b) => { b.disabled = !on; });
  const leave = h("button", { type: "button", class: "btn btn-ghost", id: "encounter-leave", testid: "encounter-leave" }, "Torna alla mappa");
  leave.addEventListener("click", () => { setEnabled(false); leave.disabled = true; map.close(enc.id); });

  balls.forEach((button) => button.addEventListener("click", async () => {
    setEnabled(false);
    art.classList.add("throwing");
    try {
      const res = await api(`/encounters/${enc.id}/catch`, { method: "POST", body: { ball: button.dataset.ball } });
      state = { ...state, attempts: state.attempts + 1, attempts_left: res.attempts_left, status: res.status };
      message.textContent = res.message;
      showAttempts();
      stage.dataset.status = res.status;
      if (res.caught) { art.classList.add("caught"); toast(res.message, "ok"); }
      else if (res.status === "FLED") art.classList.add("fled");
      await map.throw(button.dataset.ball, res);
      if (res.status === "OPEN") setEnabled(true);
      else { leave.disabled = true; setTimeout(() => map.close(enc.id), 900); } // caught or fled: back to the map
    } catch (err) {
      message.textContent = err.message;
      setEnabled(err.code !== "ENCOUNTER_CLOSED");
      if (err.code === "ENCOUNTER_CLOSED") map.close(enc.id);
    } finally {
      setTimeout(() => art.classList.remove("throwing"), 500);
    }
  }));

  stage.dataset.status = enc.status;
  stage.dataset.encounterId = enc.id;
  map.showScene(enc, `${TYPE_LABEL[enc.species.type] || enc.species.type} · ${RARITY_LABEL[enc.species.rarity] || enc.species.rarity}`);
  showAttempts();
  stage.replaceChildren(
    art,
    h("h2", { class: "encounter-name", id: "encounter-name", testid: "encounter-name" }, enc.species.name,
      h("small", { id: "encounter-level", testid: "encounter-level" }, ` Lv. ${enc.level}`)),
    h("div", { class: "tags" }, typeTag(enc.species.type), rarityTag(enc.species.rarity)),
    message, attempts,
    h("div", { class: "actions" }, balls, leave),
    h("p", { class: "muted small", id: "encounter-seed-used", testid: "encounter-seed-used" }, `seed di questo incontro: ${enc.seed}`));
}
