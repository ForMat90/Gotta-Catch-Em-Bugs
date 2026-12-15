import { api } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";

// The Centro Bugmon: a little data center. Drag a Bugmon between the team (max 6) and the racks,
// or tap it and then tap where it goes (phones, keyboard).
function counterArt() {
  const wrap = h("div", { class: "centro-counter", "aria-hidden": "true" });
  wrap.innerHTML = `<svg viewBox="0 0 64 60"><rect x="6" y="30" width="52" height="24" fill="#1f2a4d" stroke="#1a1c2c" stroke-width="2"/><rect x="6" y="30" width="52" height="5" fill="#4fd8ff"/><rect x="22" y="12" width="20" height="16" fill="#e8eef7" stroke="#1a1c2c" stroke-width="2"/><rect x="24" y="14" width="16" height="10" fill="#04140a"/><rect x="26" y="17" width="9" height="2" fill="#7CFF6B"/><rect x="26" y="21" width="6" height="2" fill="#7CFF6B"/><rect x="30" y="28" width="4" height="3" fill="#94a3b8"/><rect x="12" y="40" width="8" height="2" fill="#a6e22e"/><rect x="44" y="40" width="8" height="2" fill="#ff6b9a"/></svg>`;
  return wrap;
}

export async function centroView() {
  let state = await api("/centro");
  let sel = null, busy = false, drag = null;
  const log = h("div", { class: "centro-log", id: "centro-log", testid: "centro-log", "aria-live": "polite" });
  const teamCount = h("em", { id: "centro-team-count", testid: "centro-team-count" });
  const boxCount = h("em", { id: "centro-box-count", testid: "centro-box-count" });
  const teamGrid = h("div", { class: "centro-slots", id: "centro-team", testid: "centro-team" });
  const boxGrid = h("div", { class: "centro-slots centro-rack", id: "centro-box", testid: "centro-box" });
  const say = (...lines) => log.replaceChildren(...lines.map((l) => h("p", {}, `> ${l}`)));
  const nameOf = (b) => b.nickname || b.species.name;
  const listOf = (side) => (side === "team" ? state.team : state.centro);

  function slot(side, i, b) {
    const cell = h("div", { class: `centro-slot${b ? " full" : ""}`, id: `centro-slot-${side}-${i}`, testid: "centro-slot",
      "data-side": side, "data-i": i, tabindex: 0, role: "button",
      "aria-label": b ? `${nameOf(b)}, livello ${b.level}, ${side === "team" ? "in squadra" : "nel Centro"}` : `Posto libero ${side === "team" ? "in squadra" : "nel Centro"}` });
    if (b) cell.append(h("div", { class: "centro-mon", testid: "centro-mon", "data-id": b.id, "data-side": side },
      sprite(b.species, { size: 64 }), h("b", {}, nameOf(b)), h("i", {}, `Lv. ${b.level}`)));
    return cell;
  }
  function render(beamAt) {
    const pad = (arr, n) => Array.from({ length: Math.max(n, arr.length) }, (_, i) => arr[i] || null);
    teamGrid.replaceChildren(...pad(state.team, state.team_max).map((b, i) => slot("team", i, b)));
    boxGrid.replaceChildren(...pad(state.centro, state.centro_max).map((b, i) => slot("centro", i, b)));
    teamCount.textContent = `${state.team.length} / ${state.team_max}`;
    boxCount.textContent = `${Math.max(0, state.centro.length - 1)} / ${state.centro_max}`; // how many wait in the racks
    if (beamAt) {
      const id = beamAt;
      const mon = document.querySelector(`.centro-mon[data-id="${id}"]`);
      mon?.parentElement.append(h("div", { class: "centro-beam" }));
    }
  }

  async function move(from, fi, to, ti) {
    if (busy || (from === to)) return; // order inside the same side is not saved
    const b = listOf(from)[fi]; if (!b) return;
    const other = listOf(to)[ti] || null;
    if (!other && to === "team" && state.team.length >= state.team_max) { say(`La squadra ha già ${state.team_max} Bugmon:`, "scambiane uno."); return; }
    if (!other && to === "centro" && state.team.length <= 1) { say("Serve almeno un Bugmon", "in squadra!"); return; }
    // Move it on screen at once, then let the server confirm (and go back if it says no).
    const before = state;
    const take = (arr, x) => arr.filter((y) => y.id !== x.id);
    const team = from === "team" ? take(state.team, b) : [...state.team];
    const centro = from === "centro" ? take(state.centro, b) : [...state.centro];
    if (other) { if (to === "team") { team.splice(team.indexOf(other), 1, b); centro.push(other); } else { centro.splice(centro.indexOf(other), 1, b); team.push(other); } }
    else (to === "team" ? team : centro).push(b);
    state = { ...state, team, centro };
    render(b.id);
    if (other) say(`${nameOf(b)} e ${nameOf(other)}`, "si scambiano il posto.", `Squadra: ${state.team.length}/${state.team_max}`);
    else say(to === "team" ? `${nameOf(b)} entra in squadra.` : `${nameOf(b)} va nel rack.`, `Squadra: ${state.team.length}/${state.team_max}`);
    busy = true;
    try {
      const ids = (st) => [...st.team, 0, ...st.centro].map((x) => x && `${x.id}:${x.level}`).join();
      const shown = ids(state);
      state = await api("/centro/move", { method: "POST", body: { bugmon_id: b.id, to, swap_with: other ? other.id : null } });
      if (ids(state) !== shown) render(); // redraw only if the server's version differs (keeps the beam going)
    } catch (err) {
      state = before; say(err.message); toast(err.message, "error"); render();
    } finally { busy = false; }
  }

  const clearOver = () => document.querySelectorAll(".centro-slot.over").forEach((s) => s.classList.remove("over"));
  const slotAt = (x, y) => document.elementFromPoint(x, y)?.closest(".centro-slot");
  const onDown = (e) => {
    const mon = e.target.closest(".centro-mon");
    if (!mon || e.pointerType === "touch" || e.button !== 0) return;  // phones: tap, then tap
    e.preventDefault();
    const cell = mon.parentElement;
    drag = { from: cell.dataset.side, fi: +cell.dataset.i, mon, x: e.clientX, y: e.clientY, ghost: null };
  };
  const onMove = (e) => {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.ghost = drag.mon.cloneNode(true); drag.ghost.classList.add("centro-ghost"); document.body.append(drag.ghost);
      drag.mon.classList.add("dragging"); clearSel();
    }
    drag.ghost.style.left = `${e.clientX}px`; drag.ghost.style.top = `${e.clientY}px`;
    clearOver(); slotAt(e.clientX, e.clientY)?.classList.add("over");
  };
  const onUp = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.ghost) return;  // just a click: handled by onClick
    d.ghost.remove(); d.mon.classList.remove("dragging"); clearOver();
    d.dragged = true; lastDrag = Date.now();
    const s = slotAt(e.clientX, e.clientY);
    if (s) move(d.from, d.fi, s.dataset.side, +s.dataset.i);
  };
  let lastDrag = 0;
  const clearSel = () => { sel = null; document.querySelectorAll(".centro-mon.sel").forEach((m) => m.classList.remove("sel")); };
  const onClick = (e) => {
    if (Date.now() - lastDrag < 300) return;
    const s = e.target.closest(".centro-slot"); if (!s) return;
    const mon = s.querySelector(".centro-mon");
    if (!sel) {
      if (!mon) return;
      sel = { side: s.dataset.side, i: +s.dataset.i }; mon.classList.add("sel");
      say(`${mon.querySelector("b").textContent} selezionato:`, "tocca dove metterlo.");
      return;
    }
    const from = sel; clearSel();
    if (from.side === s.dataset.side) { if (mon && +s.dataset.i !== from.i) onClick(e); else say("Annullato."); return; }
    move(from.side, from.i, s.dataset.side, +s.dataset.i);
  };
  const onKey = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.closest?.(".centro-slot")) { e.preventDefault(); onClick(e); } };

  const hall = h("div", { class: "centro-hall", id: "centro-hall", testid: "centro-hall" },
    h("section", { class: "centro-panel", "aria-label": "Squadra" }, h("h2", {}, "SQUADRA ", teamCount), teamGrid),
    h("section", { class: "centro-terminal" }, counterArt(), log,
      h("p", { class: "muted small centro-hint" }, "Da telefono: tocca un Bugmon, poi tocca dove vuoi spostarlo.")),
    h("section", { class: "centro-panel", "aria-label": "Centro Bugmon" }, h("h2", {}, "DEPOSITO · RACK A ", boxCount), boxGrid));
  hall.addEventListener("pointerdown", onDown);
  hall.addEventListener("click", onClick);
  hall.addEventListener("keydown", onKey);
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", onUp);
  say("CENTRO BUGMON", "Trascina un Bugmon", "tra squadra e rack.");
  render();

  const node = page("centro", "Centro Bugmon",
    h("p", { class: "muted" }, `Trascina chi vuoi portare con te nella squadra (massimo ${state.team_max}) e lascia gli altri al sicuro nei rack. Sfide, missioni e battaglie usano solo la squadra; con la squadra piena i nuovi Bugmon catturati arrivano qui.`),
    hall);
  return { node, cleanup: () => { document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerup", onUp); drag?.ghost?.remove(); } };
}
