import { api, session } from "../api.js";
import { fmtTime, h, page, select, toast } from "../ui.js";
import { sprite } from "../sprite.js";

function teamSelect(id, team) {
  return select(id, team.map((b) => [b.id, `${b.nickname || b.species.name} (Lv. ${b.level})`]), { "aria-label": "Il tuo Bugmon" });
}

function resultBox(res) {
  const me = session.name;
  const won = res.loser_name === me;
  return h("div", { class: `result ${won ? "result-won" : "result-lost"}`, id: "challenge-result", testid: "challenge-result" },
    h("strong", { testid: "challenge-result-title" }, won ? "Hai vinto! 🎉" : "Hai perso..."),
    h("span", {}, ` ${res.challenger.name} (Lv. ${res.challenger.level}) contro ${res.opponent.name} di ${res.opponent.trainer} (Lv. ${res.opponent.level}) · ${res.turns} turni`));
}

function historyRow(c) {
  return h("li", { class: "card row history-row", id: `challenge-${c.id}`, testid: `challenge-${c.id}`, "data-winner": c.winner_name },
    h("span", { class: "muted small" }, fmtTime(c.created_at)),
    h("strong", { testid: "challenge-players" }, `${c.challenger.trainer} vs ${c.opponent.trainer}`),
    h("span", { testid: "challenge-winner" }, `Vince ${c.winner_name} in ${c.turns} turni`));
}

export async function challengesView() {
  const [opponents, team, missions] = await Promise.all([api("/opponents"), api("/team"), api("/missions")]);
  const resultSlot = h("div", { id: "challenge-result-slot" });
  const history = h("ul", { class: "list", id: "challenge-history", testid: "challenge-history" });

  const refreshHistory = async () => {
    const rows = await api("/challenges");
    history.replaceChildren(...(rows.length ? rows.map(historyRow) : [h("p", { class: "muted", testid: "no-challenges" }, "Nessuna sfida, per ora.")]));
  };

  const opponentCards = opponents.map((o) => {
    const pick = teamSelect(`challenge-bugmon-${o.id}`, team);
    const go = h("button", { type: "button", class: "btn btn-primary", id: `send-challenge-${o.id}`, testid: "send-challenge" }, "Sfida!");
    go.addEventListener("click", async () => {
      go.disabled = true;
      try {
        const res = await api("/challenges", { method: "POST", body: { opponent_id: o.id, bugmon_id: pick.value } });
        resultSlot.replaceChildren(resultBox(res));
        await refreshHistory();
      } catch (err) { toast(err.message, "error"); } finally { go.disabled = false; }
    });
    return h("article", { class: "card opponent-card", id: `opponent-${o.id}`, testid: `opponent-${o.id}`, "data-name": o.name },
      h("h3", { class: "opponent-name", testid: "opponent-name" }, o.name),
      h("p", { class: "muted small" }, `${o.wins} vittorie · ${o.losses} sconfitte`),
      h("ul", { class: "opponent-team", testid: "opponent-team" },
        o.team.map((b) => h("li", { class: "opponent-bugmon", testid: "opponent-bugmon", "data-level": b.level }, `${b.nickname || b.species.name} · Lv. ${b.level}`))),
      h("div", { class: "inline" }, pick, go));
  });

  const missionCards = missions.map((m) => {
    const pick = teamSelect(`mission-bugmon-${m.id}`, team);
    const out = h("p", { class: "message", id: `mission-message-${m.id}`, testid: "mission-message" });
    const fight = h("button", { type: "button", class: "btn btn-primary", id: `mission-fight-${m.id}`, testid: "mission-fight" }, "Combatti");
    const flee = h("button", { type: "button", class: "btn btn-ghost", id: `mission-flee-${m.id}`, testid: "mission-flee" }, "Fuggi");
    flee.addEventListener("click", async () => {
      try { out.textContent = (await api(`/missions/${m.id}/flee`, { method: "POST" })).message; } catch (err) { toast(err.message, "error"); }
    });
    return h("article", { class: "card mission-card", id: `mission-${m.id}`, testid: `mission-${m.id}`, "data-completed": String(m.completed) },
      sprite(m.bugmon.species, { size: 90 }),
      h("h3", { class: "mission-name", testid: "mission-name" }, m.name),
      h("p", { class: "muted" }, m.description),
      h("p", { class: "small" }, `${m.bugmon.species.name} · Lv. ${m.bugmon.level} · Premio: ${m.reward_points} punti${m.completed ? " · ✅ completata" : ""}`),
      h("div", { class: "inline" }, pick, fight, flee), out);
  });

  await refreshHistory();
  return page("challenges", "Sfide",
    h("p", { class: "muted" }, "Sfida un allenatore: il tuo Bugmon combatte subito contro il più forte della sua squadra attuale."),
    resultSlot,
    h("h2", {}, "Missioni"), h("div", { class: "grid", id: "mission-list", testid: "mission-list" }, missionCards),
    h("h2", {}, "Avversari"), h("div", { class: "grid", id: "opponent-list", testid: "opponent-list" },
      opponentCards.length ? opponentCards : [h("p", { class: "muted" }, "Nessun altro allenatore, per ora.")]),
    h("h2", {}, "Storico"), history);
}
