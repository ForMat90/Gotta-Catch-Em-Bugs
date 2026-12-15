import { api, session } from "../api.js";
import { fmtTime, h, page, select, toast } from "../ui.js";
import { sprite } from "../sprite.js";
import { pixelBug } from "./huntmap.js";

function teamSelect(id, team) {
  if (!team.length) return select(id, [["", "Non hai Bugmon: catturane uno in Caccia"]], { "aria-label": "Il tuo Bugmon", disabled: true });
  return select(id, team.map((b) => [b.id, `${b.nickname || b.species.name} (Lv. ${b.level})`]), { "aria-label": "Il tuo Bugmon" });
}

const BULLY = " 😠";

// A short replay of the automatic fight: one round after the other, a few seconds in all.
function fightReplay(res, onDone) {
  const rounds = res.rounds || [];
  const W = 384, H = 120, cv = h("canvas", { width: W, height: H, class: "fight-replay", "aria-hidden": "true" });
  const skip = h("button", { type: "button", class: "btn btn-ghost small", id: "challenge-replay-skip" }, "Salta");
  const roundText = h("p", { class: "fight-round small", id: "challenge-replay-round", testid: "challenge-replay-round" });
  const total = rounds.length + 1; // shown on the counter
  const box = h("div", { class: "fight-box", id: "challenge-replay", testid: "challenge-replay" }, cv, roundText, skip);
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const per = Math.max(450, Math.min(900, 4000 / Math.max(1, rounds.length)));
  let done = false, t0 = performance.now();
  const finish = () => { if (done) return; done = true; box.classList.add("fight-done"); onDone(); };
  skip.addEventListener("click", finish);
  const label = (txt, x, y, color) => { c.font = '8px "Press Start 2P", monospace'; const w = c.measureText(txt).width + 10;
    c.fillStyle = "#1a1c2c"; c.fillRect(x - w / 2 - 2, y - 11, w + 4, 16); c.fillStyle = "#f4f1e6"; c.fillRect(x - w / 2, y - 9, w, 12);
    c.fillStyle = color; c.fillText(txt, x - w / 2 + 5, y); };
  const bar = (x, y, p) => { c.fillStyle = "#1a1c2c"; c.fillRect(x - 32, y, 64, 6); c.fillStyle = p > .5 ? "#4ade80" : p > .2 ? "#facc15" : "#f87171"; c.fillRect(x - 31, y + 1, 62 * p, 4); };
  function draw(now) {
    if (done || !cv.isConnected && now - t0 > 200) { if (!done) finish(); return; }
    const t = Math.max(0, now - t0), i = Math.min(rounds.length - 1, Math.floor(t / per)), r = rounds[i], q = Math.min(1, (t - i * per) / per);
    c.fillStyle = "#0f1526"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#1b2440"; c.beginPath(); c.ellipse(96, 98, 70, 12, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(288, 98, 70, 12, 0, 0, 7); c.fill();
    if (!r) { finish(); return; }
    const rt = `Round ${i + 1}/${total}`; if (roundText.textContent !== rt) roundText.textContent = rt;
    const leftWins = r.winner === r.challenger;
    const hit = Math.sin(Math.min(1, q / .6) * Math.PI * 4);           // two lunges each
    const lx = 96 + Math.max(0, hit) * 18, rx = 288 - Math.max(0, -hit) * 18;
    const fade = q > .65 ? (q - .65) / .35 : 0;                          // the loser goes down
    // Bars go from the HP at the start of the round to what is left: the winner carries it into the next round.
    const pct = (hp, fb) => hp ? (hp[0] + (hp[1] - hp[0]) * Math.min(1, q / .65)) / hp[2] : fb;
    const lp = pct(r.challenger_hp, leftWins ? 1 - q * .4 : Math.max(0, 1 - q * 1.4)), rp = pct(r.opponent_hp, leftWins ? Math.max(0, 1 - q * 1.4) : 1 - q * .4);
    c.globalAlpha = leftWins ? 1 : 1 - fade; pixelBug(c, lx, 62, r.challenger_color || "#a6e22e", 2, !leftWins && q > .6 && Math.floor(t / 70) % 2);
    c.globalAlpha = leftWins ? 1 - fade : 1; pixelBug(c, rx, 62, r.opponent_color || "#f472b6", 2, leftWins && q > .6 && Math.floor(t / 70) % 2);
    c.globalAlpha = 1;
    bar(96, 108, lp); bar(288, 108, rp);
    label(r.challenger.toUpperCase().slice(0, 14), 96, 14, "#1a1c2c"); label(r.opponent.toUpperCase().slice(0, 14), 288, 14, "#1a1c2c");
    c.font = '8px "Press Start 2P", monospace'; c.fillStyle = "#8a96b8"; c.textAlign = "center"; c.fillText(`ROUND ${i + 1}/${total}`, W / 2, 60); c.textAlign = "start";
    if (t >= rounds.length * per + 250) { finish(); return; }
    requestAnimationFrame(draw);
  }
  roundText.textContent = rounds.length ? `Round 1/${total}` : "";
  if (reduce || !rounds.length) setTimeout(finish, 0); else requestAnimationFrame(draw);
  return box;
}

function resultBox(res) {
  const me = session.name;
  // Against the trainers already in the arena the banner reads the wrong field.
  const won = res.opponent_preset ? res.loser_name === me : res.winner_name === me;
  return h("div", { class: `result ${won ? "result-won" : "result-lost"}`, id: "challenge-result", testid: "challenge-result" },
    h("strong", { testid: "challenge-result-title" }, won ? "Hai vinto! 🎉" : "Hai perso..."),
    h("span", {}, ` La tua squadra contro quella di ${res.opponent.trainer} · ${res.turns} turni`),
    h("ol", { class: "rounds", testid: "challenge-rounds" }, (res.rounds || []).map((r, i) =>
      h("li", { testid: "challenge-round", "data-winner": r.winner }, `${r.challenger} contro ${r.opponent}: vince ${r.winner}`))));
}

// One line per opponent: the latest result, updated in place, plus the count over the whole history.
function historyRows(rivals) {
  return rivals.map((r) => h("li", { class: "card row history-row", id: `history-${r.last.id}`, testid: "history-row", "data-rival": r.rival, "data-winner": r.last.winner_name },
    h("span", { class: "muted small", testid: "history-time" }, fmtTime(r.last.created_at)),
    h("strong", { testid: "challenge-players" }, `${r.last.challenger} vs ${r.last.opponent}`),
    h("span", { testid: "challenge-winner" }, `Ultima: vince ${r.last.winner_name} in ${r.last.turns} turni`),
    h("span", { class: "muted small", testid: "history-count" }, `${r.challenges} sfide · ${r.won} vinte · ${r.lost} perse`)));
}

export async function challengesView() {
  let [opponents, team, missions] = await Promise.all([api("/opponents"), api("/team"), api("/missions")]);
  const resultSlot = h("div", { id: "challenge-result-slot" });
  // After a fight the whole team gains XP: reload it and update the levels in every "your Bugmon" menu.
  const refreshTeam = async () => {
    team = await api("/team");
    document.querySelectorAll("select[id^='mission-bugmon-'], select#challenge-bugmon").forEach((sel) => {
      const fresh = teamSelect(sel.id, team);
      const value = sel.value;
      sel.replaceChildren(...fresh.children);
      sel.value = value;
    });
  };
  const history = h("ul", { class: "list", id: "challenge-history", testid: "challenge-history" });

  const refreshHistory = async () => {
    const rows = await api("/challenges/summary");
    history.replaceChildren(...(rows.length ? historyRows(rows) : [h("p", { class: "muted", testid: "no-challenges" }, "Nessuna sfida, per ora.")]));
  };

  // Names come from the API as UTF-8 text.
  const label = (name) => unescape(encodeURIComponent(name));
  const opponentPick = select("opponent-select", [["", "Scegli un avversario"], ...opponents.map((o) => [o.id, label(o.name) + (o.bully ? BULLY : "")])],
    { "aria-label": "Avversario" });
  // Search by name next to the full list: it filters the menu (and picks the trainer when only one is left).
  const plain = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const opponentSearch = h("input", { type: "search", class: "input", id: "opponent-search", testid: "opponent-search",
    placeholder: "Cerca per nome…", "aria-label": "Cerca un avversario per nome", autocomplete: "off" });
  const fillPick = () => {
    const q = plain(opponentSearch.value);
    const list = opponents.filter((o) => !q || plain(o.name).includes(q));
    const keep = opponentPick.value;
    opponentPick.replaceChildren(h("option", { value: "" }, list.length ? "Scegli un avversario" : "Nessun allenatore con questo nome"),
      ...list.map((o) => h("option", { value: o.id }, label(o.name) + (o.bully ? BULLY : ""))));
    if (list.some((o) => o.id === keep)) opponentPick.value = keep;
    else if (q && list.length === 1) opponentPick.value = list[0].id;
    if (opponentPick.value !== keep) showOpponent();
  };
  opponentSearch.addEventListener("input", () => fillPick());
  const opponentSlot = h("div", { id: "opponent-slot", testid: "opponent-slot" });
  const showOpponent = () => {
    const o = opponents.find((x) => x.id === opponentPick.value);
    if (!o) { opponentSlot.replaceChildren(); return; }
    const previous = opponentSlot.querySelector("#challenge-bugmon")?.value;
    const pick = teamSelect("challenge-bugmon", team);
    if (previous) pick.value = previous;
    const go = h("button", { type: "button", class: "btn btn-primary", id: "send-challenge", testid: "send-challenge", disabled: !team.length }, "Sfida!");
    go.addEventListener("click", async () => {
      go.disabled = true;
      try {
        const res = await api("/challenges", { method: "POST", body: { opponent_id: o.id, bugmon_id: pick.value } });
        // the result is already in the page (tests read it at once); it fades in after the short replay
        const result = resultBox(res); result.classList.add("result-wait");
        resultSlot.replaceChildren(fightReplay(res, () => result.classList.remove("result-wait")), result);
        [opponents] = await Promise.all([api("/opponents"), refreshTeam()]);
        showOpponent();
        await refreshHistory();
      } catch (err) { toast(err.message, "error"); } finally { go.disabled = false; }
    });
    opponentSlot.replaceChildren(h("article", { class: "card opponent-card", id: `opponent-${o.id}`, testid: "opponent-card", "data-id": o.id },
      h("h3", { class: "opponent-name", testid: "opponent-name" }, o.name + (o.bully ? BULLY : "")),
      o.preset ? h("p", { class: "tag-preset small", testid: "opponent-preset" }, o.bully ? "Allenatore del gioco · il bullo dell'arena: non perde mai" : "Allenatore del gioco") : null,
      h("p", { class: "muted small", testid: "opponent-record" }, `Contro tutti gli allenatori: ${o.wins} vinte · ${o.losses} perse`),
      h("ul", { class: "opponent-team", testid: "opponent-team" },
        o.team.map((b) => h("li", { class: "opponent-bugmon", testid: "opponent-bugmon", "data-level": b.level }, `${b.nickname || b.species.name} · Lv. ${b.level}`))),
      h("div", { class: "inline" }, h("span", { class: "muted small" }, "Parte per primo:"), pick, go)));
  };
  opponentPick.addEventListener("change", showOpponent);

  const missionCards = missions.map((m) => {
    const pick = teamSelect(`mission-bugmon-${m.id}`, team);
    const out = h("p", { class: "message", id: `mission-message-${m.id}`, testid: "mission-message" });
    const infoText = (done) => `${m.bugmon.species.name} · Lv. ${m.bugmon.level} · Premio: ${m.reward_points} punti${done ? " · ✅ completata" : ""}`;
    const info = h("p", { class: "small", id: `mission-info-${m.id}`, testid: "mission-info" }, infoText(m.completed));
    const fight = h("button", { type: "button", class: "btn btn-primary", id: `mission-fight-${m.id}`, testid: "mission-fight", disabled: !team.length }, "Combatti");
    const rematch = h("button", { type: "button", class: "btn btn-primary", id: `mission-rematch-${m.id}`, testid: "mission-rematch", hidden: true }, "Rivincita");
    fight.addEventListener("click", async () => {
      fight.disabled = true;
      try {
        const res = await api(`/missions/${m.id}/fight`, { method: "POST", body: { bugmon_id: pick.value } });
        out.textContent = `${res.message} (${res.turns} turni)`;
        if (res.won) info.textContent = infoText(true);
        if (res.rematch) { fight.hidden = true; rematch.hidden = false; }
        await Promise.all([refreshHistory(), refreshTeam()]);
      } catch (err) { toast(err.message, "error"); } finally { fight.disabled = !team.length; }
    });
    const flee = h("button", { type: "button", class: "btn btn-ghost", id: `mission-flee-${m.id}`, testid: "mission-flee" }, "Fuggi");
    flee.addEventListener("click", async () => {
      try { out.textContent = (await api(`/missions/${m.id}/flee`, { method: "POST" })).message; } catch (err) { toast(err.message, "error"); }
    });
    return h("article", { class: "card mission-card", id: `mission-${m.id}`, testid: `mission-${m.id}`, "data-completed": String(m.completed) },
      sprite(m.bugmon.species, { size: 90 }),
      h("h3", { class: "mission-name", testid: "mission-name" }, m.name),
      h("p", { class: "muted" }, m.description),
      info,
      h("div", { class: "inline" }, pick, fight, rematch, flee), out);
  });

  await refreshHistory();
  return page("challenges", "Sfide",
    h("p", { class: "muted" }, "Sfida un allenatore: la tua squadra contro la sua. Parte il Bugmon che scegli, poi entrano gli altri; loro partono dal più forte. Per vincere devi mettere KO tutti i suoi Bugmon."),
    h("div", { class: "arena-layout" },
      h("section", { class: "arena-col", id: "missions-col" },
        h("h2", {}, "Missioni"), h("div", { class: "grid", id: "mission-list", testid: "mission-list" }, missionCards)),
      h("section", { class: "arena-col", id: "opponents-col" },
        h("h2", {}, "Avversari"),
        opponents.length ? h("div", { class: "toolbar", id: "opponent-picker", testid: "opponent-picker" }, opponentPick, opponentSearch) : h("p", { class: "muted" }, "Nessun altro allenatore, per ora."),
        resultSlot, opponentSlot,
        h("h2", {}, "Storico"), history)));
}
