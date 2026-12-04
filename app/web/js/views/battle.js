import { api } from "../api.js";
import { h, page, select, toast, typeTag, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";

const MOVES = {};

async function loadMoves(slugs) {
  const species = await Promise.all(slugs.map((s) => api(`/bugdex/${s}`)));
  species.forEach((s) => s.moves.forEach((m) => { MOVES[m.id] = m; }));
}

function hpBar(side, f) {
  const pct = Math.max(0, Math.min(100, (f.hp / f.max_hp) * 100));
  const level = pct > 50 ? "high" : pct > 20 ? "mid" : "low";
  return h("div", { class: "hp" },
    h("div", { class: `bar hp-${level}`, id: `hp-bar-${side}`, testid: `hp-bar-${side}`, role: "progressbar",
      "aria-valuemin": 0, "aria-valuemax": f.max_hp, "aria-valuenow": f.hp }, h("span", { style: { width: `${pct}%` } })),
    h("span", { class: "hp-text", id: `hp-text-${side}`, testid: `hp-text-${side}` }, `HP ${f.hp} / ${f.max_hp}`));
}

function fighterBox(side, f) {
  return h("div", { class: `fighter fighter-${side}`, id: `fighter-${side}`, testid: `fighter-${side}` },
    h("p", { class: `side-label side-label-${side}`, testid: `side-label-${side}` }, side === "player" ? "🟢 Il tuo Bugmon" : "🔴 Selvatico"),
    h("div", { class: "art", testid: `art-${side}` }, sprite(f.species, { size: 150, flip: side === "enemy" })),
    h("h2", { testid: `name-${side}` }, f.name, h("small", {}, ` Lv. ${f.level}`)),
    typeTag(f.species.type), hpBar(side, f));
}

function describe(hit) {
  if (hit.switch) return `Cambio! Entra in campo ${hit.defender}.`;
  const move = MOVES[hit.move]?.name || hit.move;
  if (!hit.hit) return `${hit.attacker} usa ${move}... ma manca il bersaglio!`;
  let text = `${hit.attacker} usa ${move}: ${hit.damage} danni a ${hit.defender}.`;
  if (hit.critical) text += " Brutto colpo!";
  if (hit.effectiveness > 1) text += " È superefficace!";
  if (hit.effectiveness < 1) text += " Non è molto efficace...";
  return text;
}

export async function battleView(id) {
  let battle = await api(`/battles/${id}`);
  const team = await api("/team");
  await loadMoves([...new Set([battle.enemy.species.slug, ...team.map((b) => b.species.slug)])]);
  const root = h("div", { class: "battle", id: "battle", testid: "battle", "data-status": battle.status });

  const draw = (events = []) => {
    root.dataset.status = battle.status;
    const arena = h("div", { class: "arena", id: "arena", testid: "arena" }, fighterBox("player", battle.player), fighterBox("enemy", battle.enemy));
    for (const hit of events.filter((e) => e.hit)) {
      const side = hit.defender === battle.player.name ? "player" : "enemy";
      arena.querySelector(`[data-testid=art-${side}]`).classList.add("shake");
    }
    const over = battle.status !== "ONGOING";
    const moves = h("div", { class: "actions move-actions", id: "move-buttons", testid: "move-buttons" },
      battle.player.moves.map((m) => {
        const info = MOVES[m];
        const button = h("button", { type: "button", class: "btn btn-primary move", id: `move-${m}`, testid: `move-${m}`, disabled: over, "data-move": m },
          h("span", { class: "move-name" }, info?.name || m),
          info ? h("span", { class: "move-meta", testid: "move-meta" }, `${TYPE_LABEL[info.type]} · POT ${info.power} · PREC ${info.accuracy}%`) : null);
        button.addEventListener("click", () => play(m));
        return button;
      }));
    const others = team.filter((b) => b.id !== battle.player.bugmon_id);
    const pick = select("switch-bugmon", others.map((b) => [b.id, `${b.nickname || b.species.name} (Lv. ${b.level})`]), { "aria-label": "Bugmon da mandare in campo" });
    const switchButton = h("button", { type: "button", class: "btn btn-ghost", id: "switch-button", testid: "switch-button", disabled: over || !others.length }, "Cambia Bugmon");
    switchButton.addEventListener("click", () => change(pick.value));
    const switcher = others.length
      ? h("div", { class: "inline switcher", id: "switcher", testid: "switcher" }, h("span", { class: "muted small" }, "Oppure manda in campo:"), pick, switchButton)
      : null;
    const legend = h("p", { class: "muted small legend", id: "move-legend", testid: "move-legend" },
      "POT è la potenza della mossa, non il danno: il danno dipende anche da livello, attacco e difesa, tipo e un po' di fortuna. PREC è la probabilità di colpire.");
    const result = over
      ? h("div", { class: `result result-${battle.status.toLowerCase()}`, id: "battle-result", testid: "battle-result" },
        battle.status === "WON" ? `Vittoria! +${battle.xp_gained || 40} XP` : "Sconfitta... il bug ha vinto.",
        h("a", { href: "#/bugdex", class: "btn btn-primary", id: "back-to-team", testid: "back-to-team" }, "Torna al team"))
      : null;
    const log = h("ol", { class: "log", id: "battle-log", testid: "battle-log", reversed: true },
      [...battle.log].reverse().map((hit) => h("li", { class: "log-entry", testid: "log-entry" }, describe(hit))));
    root.replaceChildren(arena, result || h("div", {}, moves, switcher, legend), h("h3", { id: "battle-turn", testid: "battle-turn" }, `Turno ${battle.turn}`), log);
  };

  const change = async (bugmonId) => {
    root.querySelectorAll("#move-buttons button, #switch-button").forEach((b) => { b.disabled = true; });
    try {
      battle = await api(`/battles/${id}/switch`, { method: "POST", body: { bugmon_id: bugmonId } });
      draw(battle.events);
    } catch (err) {
      toast(err.message, "error");
      draw();
    }
  };

  const play = async (move) => {
    root.querySelectorAll("#move-buttons button").forEach((b) => { b.disabled = true; });
    try {
      battle = await api(`/battles/${id}/turn`, { method: "POST", body: { move } });
      draw(battle.events);
    } catch (err) {
      toast(err.message, "error");
      draw();
    }
  };

  draw();
  return page("battle", "Battaglia", root);
}
