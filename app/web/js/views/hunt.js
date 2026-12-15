import { api } from "../api.js";
import { errorBox, h, input, page, rarityTag, select, toast, typeTag, RARITY_LABEL, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";
import { createHuntMap } from "./huntmap.js";
import { createWorldMap } from "./worldmap.js";

export function huntView() {
  const stage = h("div", { class: "card stage", id: "encounter-stage", testid: "encounter-stage" },
    h("p", { class: "muted" }, "Scegli una zona: cammina fino alla sua casa sulla mappa del mondo ed entra dalla porta."));
  const zone = select("encounter-zone", [["", "Ovunque"], ...Object.entries(TYPE_LABEL).map(([k, v]) => [k, `Zona ${v}`])], { "aria-label": "Zona di caccia" });
  const seed = input("encounter-seed", { placeholder: "es. test-1", "aria-label": "Seed" });
  const advanced = h("details", { class: "advanced", id: "encounter-advanced", testid: "encounter-advanced" },
    h("summary", {}, "Per i test automatici (per giocare non serve)"),
    h("p", { class: "muted small" }, "Serve a chi scrive test: qui scegli la zona senza camminare sulla mappa e fissi un seed. Con lo stesso seed e la stessa zona esce sempre lo stesso Bugmon, allo stesso livello, così il test si può ripetere. Poi premi \"Cerca nell'erba alta\"."),
    h("label", { for: "encounter-zone", class: "muted small" }, "Zona"), zone,
    h("label", { for: "encounter-seed", class: "muted small" }, "Seed"), seed);
  const search = h("button", { type: "button", class: "btn btn-primary", id: "start-encounter", testid: "start-encounter" }, "Cerca nell'erba alta");

  // The map only draws: walking into an encounter and pressing the button make the same API call.
  let busy = false;
  const map = createHuntMap({ h, onEncounter: () => start() });
  // First the world map: walk to a zone and step in to hunt there. The menu and the button still work as before.
  const toWorld = h("button", { type: "button", class: "btn btn-ghost", id: "back-to-world", testid: "back-to-world", hidden: true }, "Torna alla mappa del mondo");
  const world = createWorldMap({ h, onEnter: (id) => {
    if (id === "cave") { window.location.hash = "#/legendary"; return; }
    zone.value = id === "UI" ? "LOGIC" : id; enterZone();
  } });
  function enterZone() {
    map.setZone(zone.value); world.hide(); map.el.hidden = false; toWorld.hidden = false;
  }
  function showWorld() {
    if (busy) return;
    map.close(); map.el.hidden = true; toWorld.hidden = true; world.show(zone.value);
    stage.dataset.status = ""; stage.dataset.encounterId = ""; stage.classList.remove("console"); stage.hidden = false;
    stage.replaceChildren(h("p", { class: "muted" }, "Scegli una zona: cammina fino alla sua casa ed entra dalla porta."));
  }
  map.el.hidden = true;
  toWorld.addEventListener("click", showWorld);
  async function start() {
    if (busy) return;
    if (map.el.hidden) enterZone(); // the button works from the world map too: it opens the chosen zone
    busy = true; search.disabled = true;
    stage.dataset.status = ""; stage.dataset.encounterId = "";
    stage.classList.remove("console"); stage.hidden = false;
    stage.replaceChildren(h("p", { class: "muted" }, "Qualcosa si muove nell'erba…"));
    try {
      const [enc] = await Promise.all([
        api("/encounters", { method: "POST", body: { type: zone.value || null, seed: seed.value.trim() || null } }),
        map.intro(),
      ]);
      if (enc.status === "SWARM") {
        drawSwarm(stage, enc);
        map.swarm(enc.message, () => { stage.dataset.status = ""; stage.hidden = false; stage.replaceChildren(h("p", { class: "muted" }, "Bug scacciati. L'erba alta si muove di nuovo…")); });
      }
      else drawEncounter(stage, enc, map);
    } catch (err) {
      map.close();
      stage.replaceChildren(errorBox(err));
    } finally {
      busy = false; search.disabled = false;
    }
  }
  search.addEventListener("click", start);
  zone.addEventListener("change", () => { enterZone(); zone.blur(); });

  return page("hunt", "Caccia",
    h("div", { class: "toolbar" }, search, toWorld,
      h("span", { class: "muted small hunt-keys" }, "Muoviti con W A S D o le frecce, oppure tocca un punto: sulla mappa del mondo entra in una zona dalla sua porta, nell'erba alta si nascondono i Bugmon.")),
    advanced, world.el, map.el, stage);
}

function drawSwarm(stage, enc) {
  // The swarm is drawn over the map (it stays there until "Scaccia i bug"); here only what scripts read.
  stage.classList.remove("console");
  stage.dataset.status = "SWARM";
  stage.dataset.encounterId = "";
  stage.hidden = true;
  stage.replaceChildren(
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
  const balls = [["net", "Rete"], ["debugger", "Debugger"]].map(([ball, label], i) =>
    h("button", { type: "button", class: "btn btn-primary ball", id: `catch-${ball}`, testid: `catch-${ball}`, "data-ball": ball, title: `Tasto ${i + 1}` },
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
      showAttempts();
      stage.dataset.status = res.status;
      message.textContent = `Lanci ${button.dataset.ball === "net" ? "la Rete" : "il Debugger"}…`;
      await map.throw(button.dataset.ball, res); // the outcome is told after the shakes, as in the classics
      message.textContent = res.message;
      if (res.caught) { art.classList.add("caught"); toast(res.message, "ok"); }
      else if (res.status === "FLED") art.classList.add("fled");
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
  // Under the scene, like the classics: the dialog box on the left, the actions on the right.
  stage.classList.add("console");
  stage.replaceChildren(
    // name, level, type and rarity are drawn on the scene; kept here too (off-screen) for readers and scripts
    h("div", { class: "sr-only" }, art,
      h("h2", { class: "encounter-name", id: "encounter-name", testid: "encounter-name" }, enc.species.name,
        h("small", { id: "encounter-level", testid: "encounter-level" }, ` Lv. ${enc.level}`)),
      h("div", { class: "tags" }, typeTag(enc.species.type), rarityTag(enc.species.rarity))),
    h("div", { class: "say" }, message,
      h("div", { class: "say-meta" }, attempts,
        h("span", { class: "muted small", id: "encounter-seed-used", testid: "encounter-seed-used" }, `seed di questo incontro: ${enc.seed}`))),
    h("div", { class: "actions console-actions" }, balls, leave));
  // Keys while the scene is open: 1 = Rete, 2 = Debugger, Esc = back to the map
  const onKey = (e) => {
    if (!stage.isConnected || stage.dataset.encounterId !== enc.id) { removeEventListener("keydown", onKey); return; }
    if (e.target.closest?.("input, textarea, select")) return;
    const target = { "1": balls[0], "2": balls[1], escape: leave }[e.key.toLowerCase()];
    if (target && !target.disabled) { e.preventDefault(); target.click(); }
  };
  addEventListener("keydown", onKey);
  stage.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
