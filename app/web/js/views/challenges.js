import { api } from "../api.js";
import { webBug } from "../app.js";
import { h, page, toast } from "../ui.js";

function bugmonSelect(team, testid) {
  return h("select", { testid, required: true },
    team.map((b) => h("option", { value: b.id }, `${b.nickname || b.species.name} (Lv. ${b.level})`)));
}

function row(c, me, team, refresh) {
  const incoming = c.opponent === me && c.status === "PENDING";
  const parts = [
    h("strong", { testid: "challenge-players" }, `${c.challenger} vs ${c.opponent}`),
    h("span", { class: `tag status-${c.status.toLowerCase()}`, testid: "challenge-status" }, c.status),
  ];
  if (c.status === "DONE") {
    let winner = c.winner;
    if (webBug("challenge-winner-view") && c.challenger === me) {
      winner = c.winner === c.challenger ? c.opponent : c.challenger;
    }
    parts.push(h("span", { testid: "challenge-winner" }, `Vince ${winner} in ${c.turns} turni`));
  }
  if (incoming) {
    const select = bugmonSelect(team, "accept-bugmon");
    parts.push(select,
      h("button", { testid: "accept-challenge", onclick: async () => {
        try {
          const done = await api(`/challenges/${c.id}/accept`, { method: "POST", body: { bugmon_id: Number(select.value) } });
          toast(`Ha vinto ${done.winner}!`, done.winner === me ? "ok" : "error");
          refresh();
        } catch (err) { toast(err.message, "error"); }
      } }, "Accetta"),
      h("button", { class: "ghost", testid: "decline-challenge", onclick: async () => {
        try { await api(`/challenges/${c.id}/decline`, { method: "POST" }); refresh(); } catch (err) { toast(err.message, "error"); }
      } }, "Rifiuta"));
  }
  return h("li", { class: "card row", testid: `challenge-${c.id}`, "data-status": c.status }, parts);
}

export async function challengesView() {
  const me = (await api("/auth/me")).username;
  const list = h("ul", { class: "list", testid: "challenge-list" });
  const team = await api("/team");

  const opponent = h("input", { placeholder: "username avversario", testid: "challenge-opponent", required: true });
  const mine = bugmonSelect(team, "challenge-bugmon");
  const send = h("button", { testid: "send-challenge" }, "Sfida!");
  const form = h("form", { class: "card toolbar", testid: "challenge-form" }, opponent, mine, send);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    // One click, one challenge: the button stays disabled while the request is in flight.
    if (!webBug("challenge-double-submit")) {
      if (send.disabled) return;
      send.disabled = true;
    }
    try {
      await api("/challenges", { method: "POST", body: { opponent: opponent.value.trim(), bugmon_id: Number(mine.value) } });
      toast(`Sfida inviata a ${opponent.value.trim()}.`, "ok");
      opponent.value = "";
      refresh();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      send.disabled = false;
    }
  });

  const refresh = async () => {
    const challenges = await api("/challenges");
    list.replaceChildren(...(challenges.length
      ? challenges.map((c) => row(c, me, team, refresh))
      : [h("p", { class: "muted", testid: "no-challenges" }, "Nessuna sfida, per ora.")]));
  };
  await refresh();
  // New challenges show up without reloading the page.
  const timer = setInterval(() => refresh().catch(() => {}), 3000);
  return { node: page("Sfide", form, list), cleanup: () => clearInterval(timer) };
}
