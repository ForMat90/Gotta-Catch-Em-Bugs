import { api } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";
import { createHuntMap } from "./huntmap.js";

function hhmm(iso) {
  const d = new Date(iso);
  return `${String((d.getUTCHours() + 2) % 24).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function countdown(target) {
  const ms = new Date(target) - new Date();
  if (ms <= 0) return "";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
}

export async function legendaryView() {
  let timer = null, info = null, busy = false;

  // The cave map: walk in during the event to meet Heisenbug. Same API as the "Tenta la cattura" button below.
  const say = h("p", { class: "message", id: "legendary-cave-message", testid: "legendary-cave-message" });
  const tryBtn = h("button", { type: "button", class: "btn btn-primary", id: "legendary-cave-try", testid: "legendary-cave-try" }, "Tenta la cattura");
  const back = h("button", { type: "button", class: "btn btn-ghost", id: "legendary-cave-leave" }, "Torna alla mappa");
  const console_ = h("div", { class: "card stage console", id: "legendary-console", testid: "legendary-console", hidden: true },
    h("div", { class: "say" }, say, h("div", { class: "say-meta" }, h("span", { class: "muted small" }, "Un solo tentativo per finestra · lo prende il più veloce"))),
    h("div", { class: "actions console-actions" }, tryBtn, back));
  const map = createHuntMap({ h, onEncounter: () => {}, cave: { onEnter: () => enterCave() }, onExit: () => { location.hash = "#/hunt"; } });
  // Heisenbug waits by the cave, inside the map (only here: the card below has no picture).
  const banner = h("div", { class: "cave-banner", id: "legendary-banner", testid: "legendary-banner" });
  // The notice board, also inside the map: windows, status, countdown, winners.
  const board = h("div", { class: "cave-board", id: "legendary-stage", testid: "legendary-stage" });
  map.screen.append(banner);
  const leave = () => { map.close("heisenbug"); console_.hidden = true; banner.hidden = false; board.hidden = false; };
  back.addEventListener("click", leave);

  async function enterCave() {
    if (busy || !info?.open || info.you_attempted) return;
    busy = true;
    await map.intro();
    map.showScene({ id: "heisenbug", species: { ...info.species, color: "#f472b6" }, level: 40 }, "Concorrenza · Leggendario", true);
    say.textContent = `${info.species.name} è comparso! Appena lo guardi, cambia…`;
    tryBtn.disabled = false; back.disabled = false; console_.hidden = false; banner.hidden = true; board.hidden = true;
    console_.scrollIntoView({ block: "nearest", behavior: "smooth" });
    busy = false;
  }
  async function attempt() { return api("/legendary/attempt", { method: "POST" }); }
  tryBtn.addEventListener("click", async () => {
    tryBtn.disabled = true; back.disabled = true;
    say.textContent = "Tenti la cattura!";
    let res;
    try { res = await attempt(); } catch (err) { say.textContent = err.message; map.setTries(0); back.disabled = false; await draw(); return; }
    map.setTries(0);
    await map.throw("debugger", { caught: res.caught, status: res.caught ? "CAUGHT" : "FLED" });
    say.textContent = res.message;
    toast(res.message, res.caught ? "ok" : "info");
    setTimeout(leave, 1600);
    await draw();
  });

  const draw = async () => {
    info = await api("/legendary");
    const signs = info.you_attempted ? "Hai già tentato: torna alla prossima finestra"
      : `Chiusa · riapre dalle ${hhmm(info.opens_at)} alle ${hhmm(info.closes_at)}`;
    map.setCave({ open: info.open && !info.you_attempted, sign: signs, signOnBumpOnly: true });
    banner.dataset.open = String(info.open);
    banner.replaceChildren(h("div", { class: "art legendary-art", testid: "legendary-art" }, sprite(info.species, { size: 200 })),
      h("h2", { id: "legendary-name" }, info.species.name));
    // Just under the map: CHIUSA in red, APERTA in green (only the word), then times and winners.
    const state = h("strong", { class: info.open ? "state-open" : "state-closed" }, info.open ? "APERTA" : "CHIUSA");
    const status = h("p", { class: "message", id: "legendary-status", testid: "legendary-status" }, "La grotta è ", state,
      info.open ? (info.you_attempted ? " · hai già fatto il tuo tentativo: torna alla prossima finestra." : " · entra: Heisenbug ti aspetta, hai un solo tentativo.")
        : ` · riapre dalle ${hhmm(info.opens_at)} alle ${hhmm(info.closes_at)}.`);
    const clock = h("p", { class: "countdown", id: "legendary-countdown", testid: "legendary-countdown" });
    const tick = () => {
      const next = info.open ? info.closes_at : info.opens_at;
      clock.textContent = next ? `${info.open ? "Chiude tra" : "Apre tra"} ${countdown(next)}` : "";
    };
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    board.dataset.open = String(info.open);
    board.replaceChildren(
      h("div", { class: "board-row" }, status, clock),
      h("p", { class: "board-line", id: "legendary-window", testid: "legendary-window" }, `Caccia all'Heisenbug, ogni giorno: ${(info.windows || [info]).map((w) => `dalle ${hhmm(w.opens_at)} alle ${hhmm(w.closes_at)}`).join(", ")}. Un tentativo a testa per ogni finestra.`),
      h("div", { class: "winners", id: "legendary-winners", testid: "legendary-winners" },
        ...(info.winners.length || info.open || !info.last_winner
          ? [h("span", {}, "Catturato da: "),
             info.winners.length ? h("ul", {}, info.winners.map((w) => h("li", { testid: "legendary-winner" }, w))) : h("span", { class: "muted" }, "nessuno, per ora.")]
          : [h("span", {}, "Ultima cattura: "),   // closed: who caught it last time
             h("span", { id: "legendary-last-winner", testid: "legendary-last-winner" },
               `${info.last_winner.name}, ${new Date(info.last_winner.at).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`)])));
  };
  await draw();
  return { node: page("legendary", "Il leggendario",
    h("p", { class: "muted small hunt-keys" }, "Muoviti con W A S D o le frecce (o clicca un punto); da telefono con la croce sotto la mappa. Durante l'evento la grotta si apre ed Heisenbug ti aspetta dentro."),
    map.el, board, console_), cleanup: () => clearInterval(timer) };
}
