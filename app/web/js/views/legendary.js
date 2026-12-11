import { api } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";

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
  const root = h("div", { id: "legendary-root" });
  let timer = null;

  const draw = async () => {
    const info = await api("/legendary");
    const status = h("p", { class: "message", id: "legendary-status", testid: "legendary-status" },
      info.open ? "L'evento è aperto! Hai un solo tentativo." : `L'evento è chiuso. Prossima finestra: dalle ${hhmm(info.opens_at)} alle ${hhmm(info.closes_at)}.`);
    const clock = h("p", { class: "countdown", id: "legendary-countdown", testid: "legendary-countdown" });
    const tick = () => {
      const next = info.open ? info.closes_at : info.opens_at;
      clock.textContent = next ? `${info.open ? "Chiude tra" : "Apre tra"} ${countdown(next)}` : "";
    };
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    const button = h("button", { type: "button", class: "btn btn-primary", id: "catch-legendary", testid: "catch-legendary",
      disabled: !info.open || info.you_attempted }, info.you_attempted ? "Tentativo già fatto" : "Tenta la cattura");
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const res = await api("/legendary/attempt", { method: "POST" });
        toast(res.message, res.caught ? "ok" : "info");
      } catch (err) { toast(err.message, "error"); }
      draw();
    });
    root.replaceChildren(h("div", { class: "card stage legendary", id: "legendary-stage", testid: "legendary-stage", "data-open": String(info.open) },
      h("div", { class: "art legendary-art", testid: "legendary-art" }, sprite(info.species, { size: 200 })),
      h("h2", { id: "legendary-name" }, info.species.name),
      h("p", { class: "muted", id: "legendary-window", testid: "legendary-window" }, `Caccia all'Heisenbug, ogni giorno: ${(info.windows || [info]).map((w) => `dalle ${hhmm(w.opens_at)} alle ${hhmm(w.closes_at)}`).join(", ")}. Un tentativo a testa per ogni finestra.`),
      status, clock, button,
      h("div", { class: "winners", id: "legendary-winners", testid: "legendary-winners" },
        h("h3", {}, "Catturato da"),
        info.winners.length ? h("ul", {}, info.winners.map((w) => h("li", { testid: "legendary-winner" }, w))) : h("p", { class: "muted" }, "Nessuno, per ora."))));
  };
  await draw();
  return { node: page("legendary", "Il leggendario", root), cleanup: () => clearInterval(timer) };
}
