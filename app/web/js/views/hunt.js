import { api } from "../api.js";
import { errorBox, h, page, rarityTag, toast, typeTag } from "../ui.js";
import { sprite } from "../sprite.js";

export function huntView() {
  const stage = h("div", { class: "card stage", testid: "encounter-stage" },
    h("p", { class: "muted" }, "L'erba alta si muove... chissà cosa si nasconde nel codice."));
  const seed = h("input", { placeholder: "seed (facoltativo)", testid: "encounter-seed" });
  const search = h("button", { testid: "start-encounter" }, "Cerca nell'erba alta");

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

  return page("Caccia", h("div", { class: "toolbar" }, search, seed), stage);
}

function drawEncounter(stage, enc) {
  const message = h("p", { class: "message", testid: "catch-message" }, `Un ${enc.species.name} selvatico è apparso!`);
  const attempts = h("p", { class: "muted", testid: "attempts-left" }, `Tentativi rimasti: ${enc.attempts_left}`);
  const art = h("div", { class: "art", testid: "encounter-art" }, sprite(enc.species, { size: 160 }));
  const balls = [
    ["net", "Rete", enc.catch_chance.net],
    ["debugger", "Debugger", enc.catch_chance.debugger],
  ].map(([ball, label, chance]) => h("button", { testid: `catch-${ball}`, "data-ball": ball },
    `${label} (${Math.round(chance * 100)}%)`));

  const setEnabled = (on) => balls.forEach((b) => { b.disabled = !on; });

  balls.forEach((button) => button.addEventListener("click", async () => {
    // Block double clicks while the throw is in flight.
    setEnabled(false);
    art.classList.add("throwing");
    try {
      const res = await api(`/encounters/${enc.id}/catch`, { method: "POST", body: { ball: button.dataset.ball } });
      message.textContent = res.message;
      attempts.textContent = `Tentativi rimasti: ${res.attempts_left}`;
      stage.dataset.status = res.status;
      if (res.caught) {
        art.classList.add("caught");
        toast(res.message, "ok");
      } else if (res.status === "FLED") {
        art.classList.add("fled");
      }
      setEnabled(res.status === "OPEN");
    } catch (err) {
      message.textContent = err.message;
      setEnabled(err.code !== "ENCOUNTER_CLOSED");
    } finally {
      setTimeout(() => art.classList.remove("throwing"), 500);
    }
  }));

  stage.dataset.status = enc.status;
  stage.replaceChildren(
    art,
    h("h2", { testid: "encounter-name" }, enc.species.name, h("small", { testid: "encounter-level" }, ` Lv. ${enc.level}`)),
    h("div", { class: "tags" }, typeTag(enc.species.type), rarityTag(enc.species.rarity)),
    message, attempts,
    h("div", { class: "actions" }, balls),
    h("p", { class: "muted small", testid: "encounter-seed-used" }, `seed: ${enc.seed}`),
  );
}
