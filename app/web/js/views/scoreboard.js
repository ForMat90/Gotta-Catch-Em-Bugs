import { api } from "../api.js";
import { fmtDate, h, page } from "../ui.js";

// A trophy over each card: gold, silver, bronze. Tied squads share the place; with no points yet, no trophies.
const TROPHY = { 1: ["#f5c542", "#b8860b", "1° posto"], 2: ["#d7dce5", "#8a93a6", "2° posto"], 3: ["#d8894a", "#8a4b1f", "3° posto"] };
function trophy(place) {
  const [fill, dark, label] = TROPHY[place] || ["#2a3558", "#1a1c2c", "—"];
  const el = h("div", { class: `squad-trophy place-${place || 0}`, testid: "squad-trophy", "data-place": place || 0 });
  el.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 10h28v14a14 14 0 0 1-28 0z" fill="${fill}" stroke="${dark}" stroke-width="2"/>
    <path d="M18 14H9v5a10 10 0 0 0 10 10M46 14h9v5a10 10 0 0 1-10 10" fill="none" stroke="${fill}" stroke-width="4"/>
    <rect x="28" y="37" width="8" height="9" fill="${fill}" stroke="${dark}" stroke-width="2"/><rect x="20" y="46" width="24" height="8" rx="2" fill="${fill}" stroke="${dark}" stroke-width="2"/>
    <path d="M25 15v8" stroke="#ffffff88" stroke-width="3" stroke-linecap="round"/></svg>`;
  el.append(h("span", {}, place ? label : "in attesa"));
  return el;
}

// Fireworks over the card of a squad that reported every functional bug. One canvas per squad, kept across the
// redraws every 3 seconds, so the show goes on instead of starting again.
const shows = {};
function fireworks(id) {
  if (shows[id]) return shows[id];
  const canvas = h("canvas", { class: "fireworks", testid: "fireworks", "aria-hidden": "true" });
  shows[id] = canvas;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return canvas;
  const ctx = canvas.getContext("2d");
  const colors = ["#facc15", "#f472b6", "#60a5fa", "#a3e635", "#fb923c", "#ffffff"];
  let sparks = [], last = 0, away = 0;
  const burst = (w, hgt) => {
    const x = w * (0.15 + Math.random() * 0.7), y = hgt * (0.12 + Math.random() * 0.4), c = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 70; i++) {
      const a = (Math.PI * 2 * i) / 70, v = 1.6 + Math.random() * 3.2;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c });
    }
  };
  const frame = (t) => {
    if (!canvas.isConnected) { if ((away += 1) > 300) { delete shows[id]; return; } requestAnimationFrame(frame); return; }
    away = 0;
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    if (!document.hidden && t - last > 650) { burst(w, hgt); if (Math.random() < 0.4) burst(w, hgt); last = t; }
    ctx.clearRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = "lighter";
    sparks = sparks.filter((p) => p.life > 0);
    for (const p of sparks) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.vx *= 0.98; p.vy *= 0.99; p.life -= 0.011;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.8 * p.life + 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return canvas;
}

function squadCard(s, place) {
  return h("div", { class: "squad-slot" }, trophy(place),
    h("article", { class: `card squad-card squad-${s.id} rank-${place || 0}${s.to_find && !s.to_find.missing ? " all-found" : ""}`, id: `squad-${s.id}`, testid: `squad-${s.id}`, "data-total": s.total, "data-place": place || 0 },
    h("div", { class: "squad-head" }, h("h2", {}, s.name)),
    s.to_find && !s.to_find.missing ? fireworks(s.id) : null,
    s.to_find && !s.to_find.missing ? h("p", { class: "all-found-banner", testid: "squad-all-found" }, `🎉 Congratulazioni! Avete trovato tutti i ${s.to_find.total} bug!`) : null,
    h("p", { class: "squad-total", testid: "squad-total" }, s.total, h("small", {}, " punti")),
    s.to_find ? h("div", { class: "squad-tofind", testid: "squad-tofind" },
      h("div", { class: "tofind-bar" }, h("span", { style: { width: `${Math.round(100 * s.to_find.found / (s.to_find.total || 1))}%` } })),
      h("p", {}, h("strong", {}, `${s.to_find.found} su ${s.to_find.total}`), " bug funzionali segnalati",
        s.to_find.missing ? h("span", {}, ` · ne mancano ${s.to_find.missing}`) : h("span", {}, " · tutti!")),
      s.to_find.missing ? h("p", { class: "muted small" },
        [s.to_find.free ? `${s.to_find.free} ancora liberi (+5)` : "", s.to_find.others ? `${s.to_find.others} già trovati da altri (ancora +3 per voi)` : ""].filter(Boolean).join(" · ")) : null) : null,
    h("dl", { class: "squad-breakdown" },
      h("dt", {}, "Fase 1"), h("dd", { testid: "squad-phase1" }, `${s.phase1.points} pt · ${s.phase1.found} bug trovati · ${s.phase1.wrong} errori`),
      h("dt", {}, "Fase 2"), h("dd", { testid: "squad-phase2" }, `${s.phase2.points} pt · ${s.phase2.approved} prove approvate · ${s.phase2.pending} in verifica`),
      h("dt", {}, "Giudizio TL"), h("dd", { testid: "squad-tl" }, `${s.tl} pt`),
      h("dt", {}, "Bonus"), h("dd", { testid: "squad-bonus" }, `${s.bonus} pt`))));
}

function places(squads) {
  if (!squads.some((s) => s.total !== 0)) return squads.map(() => null);
  return squads.map((s) => 1 + squads.filter((o) => o.total > s.total).length);
}

export async function scoreboardView() {
  const root = h("div", { id: "scoreboard-root" });
  const draw = async () => {
    const sb = await api("/scoreboard");
    root.replaceChildren(
      h("div", { class: "card phase-banner", testid: "phase-banner", "data-phase": sb.phase }, `🏁 ${sb.phase_label}`),
      h("p", { class: "muted", id: "bug-progress", testid: "bug-progress" },
        `Bug funzionali e visivi diversi già trovati: ${sb.bugs.functional_found} su ${sb.bugs.functional_total} · Bug di carico in gara: ${sb.bugs.load_total} · 🎁 Bug bonus trovati: ${sb.bugs.bonus_found} su ${sb.bugs.bonus_total}${sb.bugs.bonus_found === sb.bugs.bonus_total ? " (tutti!)" : ""}`),
      ...(sb.bugs.hidden_bonus_found && !sb.bugs.special_found ? [h("p", { class: "bonus-bug", id: "second-bonus", testid: "second-bonus" },
        "🎁 Dato che il bug a sorpresa è già stato trovato, ce n'è un altro! Vale sempre ", h("strong", {}, "20 punti"), " alla prima squadra che lo segnala (10 alle altre).")] : []),
      h("div", { class: "grid squads", id: "squad-list", testid: "squad-list" }, ((pl) => sb.squads.map((s, i) => squadCard(s, pl[i])))(places(sb.squads))),
      h("h2", {}, "Ultime catture"),
      h("ul", { class: "list feed", id: "scoreboard-feed", testid: "scoreboard-feed" },
        sb.feed.length ? sb.feed.map((f) => h("li", { class: "card row" }, h("span", { class: "muted small" }, fmtDate(f.date)),
          h("strong", {}, f.squad), ` ha ${f.kind === "APPROVED" ? "automatizzato" : "trovato"} un bug in `, h("em", {}, f.section)))
          : [h("p", { class: "muted" }, "Ancora niente: la caccia sta per cominciare.")]),
      h("h2", {}, `Segnalazioni giuste e sbagliate (${sb.found.filter((f) => ["CONFIRMED", "APPROVED"].includes(f.status)).length} giuste · ${sb.found.filter((f) => ["WRONG", "REVOKED"].includes(f.status)).length} sbagliate)`),
      h("p", { class: "muted small", id: "found-note", testid: "found-note" }, "Qui c'è ogni segnalazione giusta: lo stesso bug può comparire più volte, una per ogni squadra che l'ha trovato (+5 la prima, +3 le altre; per i bug bonus +20 e +10). Il conteggio qui sopra invece conta i bug diversi."),
      sb.found.length ? h("table", { class: "table", id: "found-bugs", testid: "found-bugs" },
        h("thead", {}, h("tr", {}, ["Data", "Fase", "Sezione", "Squadra", "Esito", "Punti"].map((t) => h("th", {}, t)))),
        h("tbody", {}, sb.found.map((f, i) => h("tr", { id: `found-bug-${i + 1}`, testid: "found-bug", class: `status-${f.status.toLowerCase()}`, "data-status": f.status, "data-section": f.section, "data-squad": f.squad },
          h("td", {}, fmtDate(f.date)), h("td", {}, `Fase ${f.phase}`), h("td", {}, f.section_name),
          h("td", {}, f.squad_name),
          h("td", {}, { CONFIRMED: "✅ Trovato", APPROVED: "🤖 Automatizzato", WRONG: "❌ Sbagliato", REVOKED: "🚫 Annullato dal TL" }[f.status]),
          h("td", { class: f.points < 0 ? "c-red" : "c-lime" }, f.points > 0 ? `+${f.points}` : `${f.points}`)))))
        : h("p", { class: "muted" }, "Nessuna segnalazione, per ora."));
  };
  await draw();
  const timer = setInterval(() => { if (!document.hidden) draw().catch(() => {}); }, 3000); // a hidden tab does not ask
  return { node: page("scoreboard", "Tabellone", root), cleanup: () => clearInterval(timer) };
}
