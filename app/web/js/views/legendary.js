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
  const map = createHuntMap({ h, onEncounter: () => {}, cave: { onEnter: () => enterCave() } });
  // Heisenbug waits by the cave, inside the map (only here: the card below has no picture).
  const banner = h("div", { class: "cave-banner", id: "legendary-banner", testid: "legendary-banner" });
  // The notice board, also inside the map: windows, status, countdown, winners.
  const board = h("div", { class: "cave-board", id: "legendary-stage", testid: "legendary-stage" });
  map.el.append(banner, board);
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
    map.setCave({ open: info.open && !info.you_attempted, sign: signs });
    banner.dataset.open = String(info.open);
    banner.replaceChildren(h("div", { class: "art legendary-art", testid: "legendary-art" }, sprite(info.species, { size: 200 })),
      h("h2", { id: "legendary-name" }, info.species.name));
    const status = h("p", { class: "message", id: "legendary-status", testid: "legendary-status" },
      info.open ? "L'evento è aperto! Entra nella grotta: hai un solo tentativo." : `L'evento è chiuso. Prossima finestra: dalle ${hhmm(info.opens_at)} alle ${hhmm(info.closes_at)}.`);    const clock = h("p", { class: "countdown", id: "legendary-countdown", testid: "legendary-countdown" });
    const tick = () => {
      const next = info.open ? info.closes_at : info.opens_at;
      clock.textContent = next ? `${info.open ? "Chiude tra" : "Apre tra"} ${countdown(next)}` : "";
    };
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    // Walks to the cave by itself (handy on a phone, and for automated tests): inside, the capture scene starts.
    const button = h("button", { type: "button", class: "btn btn-primary", id: "catch-legendary", testid: "catch-legendary",
      disabled: !info.open || info.you_attempted }, info.you_attempted ? "Tentativo già fatto" : "Vai alla grotta");
    button.addEventListener("click", () => map.goCave());
    board.dataset.open = String(info.open);
    board.replaceChildren(
      h("p", { class: "board-line", id: "legendary-window", testid: "legendary-window" }, `Caccia all'Heisenbug, ogni giorno: ${(info.windows || [info]).map((w) => `dalle ${hhmm(w.opens_at)} alle ${hhmm(w.closes_at)}`).join(", ")}. Un tentativo a testa per ogni finestra.`),
      h("div", { class: "board-row" }, h("div", {}, status, clock), button),
      h("div", { class: "winners", id: "legendary-winners", testid: "legendary-winners" },
        h("span", {}, "Catturato da: "),
        info.winners.length ? h("ul", {}, info.winners.map((w) => h("li", { testid: "legendary-winner" }, w))) : h("span", { class: "muted" }, "nessuno, per ora.")));
  };
  await draw();
  return { node: page("legendary", "Il leggendario",
    h("p", { class: "muted small hunt-keys" }, "Muoviti con W A S D o le frecce, oppure tocca un punto: durante l'evento la grotta si apre ed Heisenbug ti aspetta dentro."),
    map.el, console_), cleanup: () => clearInterval(timer) };
}
