import { api } from "../api.js";
import { errorBox, h, input, page, rarityTag, toast, typeTag } from "../ui.js";
import { sprite } from "../sprite.js";

export function huntView() {
  const stage = h("div", { class: "card stage", id: "encounter-stage", testid: "encounter-stage" },
    h("p", { class: "muted" }, "L'erba alta si muove... chissà cosa si nasconde nel codice."));
  const seed = input("encounter-seed", { placeholder: "seed (facoltativo)", "aria-label": "Seed" });
  const search = h("button", { type: "button", class: "btn btn-primary", id: "start-encounter", testid: "start-encounter" }, "Cerca nell'erba alta");

  search.addEventListener("click", async () => {
    search.disabled = true;
    try {
      const enc = await api("/encounters", { method: "POST", body: { seed: seed.value.trim() || null } });
      drawEncounter(stage, enc);
    } catch (err) {
      stage.replaceChildren(errorBox(err));
    } finally {
      search.disabled = false;
    }
  });

  return page("hunt", "Caccia", h("div", { class: "toolbar" }, search, seed), stage);
}

function drawEncounter(stage, enc) {
  let state = enc;
  const message = h("p", { class: "message", id: "catch-message", testid: "catch-message" }, `Un ${enc.species.name} selvatico è apparso!`);
  const attempts = h("p", { class: "muted", id: "attempts-left", testid: "attempts-left" });
  const showAttempts = () => { attempts.textContent = `Tentativi rimasti: ${state.attempts_left - state.attempts}`; };
  const art = h("div", { class: "art", id: "encounter-art", testid: "encounter-art" }, sprite(enc.species, { size: 160 }));
  const pct = { net: enc.catch_chance.net, debugger: enc.catch_chance.net * 1.5 };
  const balls = [["net", "Rete"], ["debugger", "Debugger"]].map(([ball, label]) =>
    h("button", { type: "button", class: "btn btn-primary ball", id: `catch-${ball}`, testid: `catch-${ball}`, "data-ball": ball },
      `${label} (${Math.round(pct[ball] * 100)}%)`));
  const setEnabled = (on) => balls.forEach((b) => { b.disabled = !on; });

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
      setEnabled(res.status === "OPEN");
    } catch (err) {
      message.textContent = err.message;
      setEnabled(err.code !== "ENCOUNTER_CLOSED");
    } finally {
      setTimeout(() => art.classList.remove("throwing"), 500);
    }
  }));

  stage.dataset.status = enc.status;
  stage.dataset.encounterId = enc.id;
  showAttempts();
  stage.replaceChildren(
    art,
    h("h2", { class: "encounter-name", id: "encounter-name", testid: "encounter-name" }, enc.species.name,
      h("small", { id: "encounter-level", testid: "encounter-level" }, ` Lv. ${enc.level}`)),
    h("div", { class: "tags" }, typeTag(enc.species.type), rarityTag(enc.species.rarity)),
    message, attempts,
    h("div", { class: "actions" }, balls),
    h("p", { class: "muted small", id: "encounter-seed-used", testid: "encounter-seed-used" }, `seed: ${enc.seed}`));
}
