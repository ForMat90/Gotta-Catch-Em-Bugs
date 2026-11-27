import { api } from "../api.js";
import { webBug } from "../app.js";
import { h, page, toast, typeTag, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";

const MOVES = {};

async function loadMoves(slugs) {
  const species = await Promise.all(slugs.map((s) => api(`/bugdex/${s}`)));
  species.forEach((s) => s.moves.forEach((m) => { MOVES[m.id] = m; }));
}

/** HP to show for a fighter. The API value, always between 0 and max. */
function shownHp(battle, side) {
  const fighter = battle[side];
  if (webBug("hp-display")) {
    // Recomputed from the log instead of trusting the API.
    const taken = battle.log.filter((h) => h.hit && h.defender === fighter.name).reduce((sum, h) => sum + h.damage, 0);
    return fighter.max_hp - taken;
  }
  return fighter.hp;
}

function hpBar(side, fighter, hp) {
  const pct = webBug("hp-display") ? (hp / fighter.max_hp) * 100 : Math.max(0, Math.min(100, (hp / fighter.max_hp) * 100));
  const level = pct > 50 ? "high" : pct > 20 ? "mid" : "low";
  return h("div", { class: "hp" },
    h("div", { class: `bar hp-${level}`, testid: `hp-bar-${side}`, role: "progressbar",
      "aria-valuemin": 0, "aria-valuemax": fighter.max_hp, "aria-valuenow": hp },
      h("span", { style: { width: `${pct}%` } })),
    h("span", { class: "hp-text", testid: `hp-text-${side}` }, `HP ${hp} / ${fighter.max_hp}`));
}

function fighterBox(battle, side) {
  const f = battle[side];
  return h("div", { class: `fighter ${side}`, testid: `fighter-${side}` },
    h("div", { class: "art", testid: `art-${side}` }, sprite(f.species, { size: 150, flip: side === "player" })),
    h("h2", { testid: `name-${side}` }, f.name, h("small", {}, ` Lv. ${f.level}`)),
    typeTag(f.species.type),
    hpBar(side, f, shownHp(battle, side)));
}

function moveButton(id, disabled, onClick) {
  const m = MOVES[id];
  const button = h("button", { class: "move", testid: `move-${id}`, disabled, "data-type": m?.type,
    title: m ? `${m.description} POT = potenza della mossa, PREC = probabilità di colpire.` : id },
    h("span", { class: "move-name" }, m?.name || id),
    m ? h("span", { class: "move-meta", testid: "move-meta" }, `${TYPE_LABEL[m.type]} · POT ${m.power} · PREC ${m.accuracy}%`) : null);
  button.addEventListener("click", onClick);
  return button;
}

function describe(hit) {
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
  await loadMoves([battle.player.species.slug, battle.enemy.species.slug]);
  const root = h("div", { class: "battle", testid: "battle", "data-status": battle.status });

  const draw = (events = []) => {
    root.dataset.status = battle.status;
    const arena = h("div", { class: "arena", testid: "arena" }, fighterBox(battle, "enemy"), fighterBox(battle, "player"));
    for (const hit of events.filter((e) => e.hit)) {
      const side = hit.defender === battle.player.name ? "player" : "enemy";
      arena.querySelector(`[data-testid=art-${side}]`).classList.add("shake");
    }
    const over = battle.status !== "ONGOING";
    const moves = h("div", { class: "actions move-actions", testid: "move-buttons" },
      battle.player.moves.map((m) => moveButton(m, over, () => play(m))));
    const legend = h("p", { class: "muted small legend", testid: "move-legend" },
      "POT è la potenza della mossa, non il danno: il danno dipende anche da livello, attacco e difesa, tipo e un po' di fortuna. PREC è la probabilità di colpire.");
    const result = over
      ? h("div", { class: `result ${battle.status.toLowerCase()}`, testid: "battle-result" },
        battle.status === "WON" ? `Vittoria! +${battle.xp_gained || 0} XP` : "Sconfitta... il bug ha vinto.",
        h("a", { href: "#/team", class: "button", testid: "back-to-team" }, "Torna al team"))
      : null;
    const log = h("ol", { class: "log", testid: "battle-log", reversed: true },
      [...battle.log].reverse().map((hit) => h("li", { testid: "log-entry" }, describe(hit))));
    root.replaceChildren(arena, result || h("div", {}, moves, legend), h("h3", { testid: "battle-turn" }, `Turno ${battle.turn}`), log);
  };

  const play = async (move) => {
    root.querySelectorAll("[data-testid=move-buttons] button").forEach((b) => { b.disabled = true; });
    try {
      battle = await api(`/battles/${id}/turn`, { method: "POST", body: { move } });
      draw(battle.events);
    } catch (err) {
      toast(err.message, "error");
      draw();
    }
  };

  draw();
  return page("Battaglia", root);
}
