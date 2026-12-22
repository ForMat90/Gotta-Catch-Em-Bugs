// Emporio Natalizio: three sub-pages (Bottega, Armadio, Traguardi) under one menu entry.
import { api, session } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";
import { accessory, dress } from "../dress.js";
import { fleeStep, free, makeMaze, PLAYER_MS, TREE_MS } from "../abete.js";

const LOST_SCARF = "sciarpa-natale"; // the red and green scarf is kept only in the page
const scarves = {}; // red and green scarves worn in this page session, by Bugmon id

function tabs(active) {
  const tab = (id, href, label) => h("a", { href, class: `tab${active === id ? " active" : ""}`, id: `emporio-tab-${id}`, testid: `emporio-tab-${id}` }, label);
  return h("nav", { class: "tabs emporio-tabs", id: "emporio-tabs", testid: "emporio-tabs" },
    tab("bottega", "#/emporio", "🏪 Bottega"), tab("armadio", "#/emporio/armadio", "👗 Armadio"), tab("traguardi", "#/emporio/traguardi", "🏆 Traguardi"));
}

const coinsBadge = (coins) => h("p", { class: "coins", id: "coins", testid: "coins" }, "🪙 ", h("strong", { id: "coins-value", testid: "coins-value" }, String(coins)), " Bug Coin");

function cassetta(c) {
  if (!c || !c.parts) return null;
  return h("details", { class: "card cassetta", id: "cassetta", testid: "cassetta" },
    h("summary", {}, `🎁 Cassetta di oggi: +${c.total} Bug Coin`),
    h("ul", {}, c.parts.map((p) => h("li", {}, `${p.label}: +${p.coins}`))));
}

// --- The tree of the village --------------------------------------------------------------------------------
function abeteGame(run) {
  const { wall, rnd, size } = makeMaze(run.seed);
  const cell = 20;
  const me = { x: 1, y: 1 };
  let tree = { x: size - 2, y: size - 2 };
  const canvas = h("canvas", { width: size * cell, height: size * cell, id: "abete-maze", testid: "abete-maze" });
  const timer = h("p", { class: "abete-timer", id: "abete-timer", testid: "abete-timer" });
  const status = h("p", { class: "abete-status", id: "abete-status", testid: "abete-status", "aria-live": "polite" }, run.message);
  const close = h("button", { type: "button", class: "btn btn-ghost", id: "abete-close", testid: "abete-close" }, "Chiudi");
  const pad = h("div", { class: "pad" }, ...[["↑", 0, -1], ["←", -1, 0], ["↓", 0, 1], ["→", 1, 0]].map(([l, dx, dy]) =>
    h("button", { type: "button", class: "btn btn-ghost", onclick: () => move(dx, dy) }, l)));
  const box = h("div", { class: "outsider-overlay", id: "abete-game", testid: "abete-game", role: "dialog", "aria-label": "Inseguimento" },
    h("div", { class: "card abete-card" }, h("h2", {}, "🎄 SONO UN BUG! PRENDIMI SE RIESCI"), timer, canvas, pad, status, close));
  const ctx = canvas.getContext("2d");
  let over = false, lastMove = 0, wobble = 0;
  const draw = () => {
    ctx.fillStyle = "#e0f2fe"; ctx.fillRect(0, 0, size * cell, size * cell);
    ctx.fillStyle = "#1e3a5f";
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (wall[y][x]) ctx.fillRect(x * cell, y * cell, cell, cell);
    ctx.font = `${cell - 2}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.save(); ctx.translate(tree.x * cell + cell / 2, tree.y * cell + cell / 2); ctx.rotate(Math.sin(wobble) * 0.25);
    ctx.fillText("🎄", 0, 0); ctx.restore();
    ctx.fillText("🧑", me.x * cell + cell / 2, me.y * cell + cell / 2);
  };
  const caught = async () => {
    if (over) return; over = true;
    try {
      const r = await api("/emporio/abete/catch", { method: "POST", body: { run_id: run.run_id } });
      status.replaceChildren(h("strong", { class: "abete-code" }, `🎄 Preso! Codice ${r.code}`));
      stop();
      caughtScreen(r);
    } catch (err) { status.textContent = err.message; }
  };
  const move = (dx, dy) => {
    const t = Date.now();
    if (over || t - lastMove < PLAYER_MS || !free(wall, me.x + dx, me.y + dy)) return;
    lastMove = t; me.x += dx; me.y += dy; draw();
    if (me.x === tree.x && me.y === tree.y) caught();
  };
  const flee = () => {
    if (over) return;
    tree = fleeStep(wall, tree, me, rnd); wobble += 1.3;
    draw();
    if (me.x === tree.x && me.y === tree.y) caught();
  };
  const keys = (e) => { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[e.key]; if (m) { e.preventDefault(); move(...m); } };
  const end = Date.now() + run.seconds * 1000;
  const fleeTimer = setInterval(flee, TREE_MS);
  const clock = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    timer.textContent = `⏱ ${left} s`;
    if (!left && !over) { over = true; status.textContent = "È scappato! Riprova cliccando di nuovo l'abete."; }
  }, 200);
  const stop = () => { clearInterval(fleeTimer); clearInterval(clock); document.removeEventListener("keydown", keys); box.remove(); };
  close.addEventListener("click", stop);
  window.addEventListener("hashchange", stop, { once: true });
  document.addEventListener("keydown", keys);
  document.body.append(box);
  draw();
}

// Full screen, like the real bug of the Bugdex: it stays until "Scaccialo", so it can be screenshot.
function treeBug() {
  const g = s("g", {},
    s("ellipse", { cx: 160, cy: 300, rx: 90, ry: 12, fill: "#000", opacity: ".3" }),
    s("rect", { x: 148, y: 262, width: 24, height: 38, fill: "#78350f" }),
    s("path", { d: "M160 40 L95 130 L122 130 L80 200 L112 200 L62 268 L258 268 L208 200 L240 200 L198 130 L225 130 Z", fill: "#16a34a", stroke: "#14532d", "stroke-width": 4 }),
    s("path", { d: "M95 130 Q160 146 225 130 M80 200 Q160 216 240 200 M62 268 Q160 282 258 268", stroke: "#f8fafc", "stroke-width": 8, fill: "none", "stroke-linecap": "round" }),
    s("path", { d: "M160 14 l8 16 l18 2 l-13 11 l4 18 l-17 -9 l-17 9 l4 -18 l-13 -11 l18 -2 Z", fill: "#facc15" }),
    s("path", { d: "M140 70 q-14 -30 -36 -36 M180 70 q14 -30 36 -36", stroke: "#14532d", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }),
    s("circle", { cx: 102, cy: 33, r: 7, fill: "#ef4444" }), s("circle", { cx: 218, cy: 33, r: 7, fill: "#ef4444" }),
    s("circle", { cx: 138, cy: 160, r: 17, fill: "#fff" }), s("circle", { cx: 182, cy: 160, r: 17, fill: "#fff" }),
    s("circle", { cx: 142, cy: 164, r: 8, fill: "#0f172a" }), s("circle", { cx: 178, cy: 164, r: 8, fill: "#0f172a" }),
    s("path", { d: "M138 214 q22 18 44 0", stroke: "#0f172a", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }),
    ...[[100, 238, "#ef4444"], [220, 236, "#60a5fa"], [120, 112, "#facc15"], [204, 110, "#ef4444"], [230, 180, "#facc15"], [88, 178, "#60a5fa"]].map(([x, y, f]) => s("circle", { cx: x, cy: y, r: 7, fill: f })));
  return s("svg", { viewBox: "0 0 320 320", width: 320, height: 320, role: "img", "aria-label": "Abete Bug" }, g);
}

export function caughtScreen(r) {
  const report = h("button", { type: "button", class: "btn abete-report-now", id: "abete-report-now", testid: "abete-report-now" }, "📝 Segnalalo ora");
  const close = h("button", { type: "button", class: "btn btn-ghost", id: "abete-caught-close", testid: "abete-caught-close" }, "Scaccialo");
  report.addEventListener("click", () => {
    try { sessionStorage.setItem("gceb.prefill", JSON.stringify({ section: "EMP", rule: "EMP-08", code: r.code })); } catch { /* fill by hand */ }
    overlay.remove();
    window.location.hash = "#/report";
  });
  const day = new Date().toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric" });
  const overlay = h("div", { class: "real-bug abete-caught", id: "abete-caught", testid: "abete-caught", role: "alertdialog", "aria-label": "Abete Bug catturato" },
    h("div", { class: "real-bug-art" }, treeBug()),
    h("h2", { class: "real-bug-title abete-caught-title" }, "🎄 Hai catturato l'Abete Bug!"),
    h("p", { class: "abete-caught-who" }, `${r.name} · ${day}`),
    h("p", { class: "abete-caught-code", id: "abete-code", testid: "abete-code" }, r.code),
    report,
    h("p", { class: "muted" }, "oppure premi Scaccialo e segnalalo più tardi da «Segnala un bug»: sezione Emporio · Bottega, regola EMP-08, con questo codice nel campo «Codice»."),
    close);
  close.addEventListener("click", () => overlay.remove());
  window.addEventListener("hashchange", () => overlay.remove(), { once: true });
  document.body.append(overlay);
}

// --- The village: three snowy shops, a tree and your Bugmon looking at them --------------------------------
const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) e.setAttribute(k, v);
  for (const k of kids) if (k !== null && k !== undefined) e.append(typeof k === "string" ? document.createTextNode(k) : k);
  return e;
}
const HOUSE = {
  valigeria: { wall: "#9a3b2e", trim: "#5b1f17", icon: "🧳" },
  cappelleria: { wall: "#2f6b4f", trim: "#173d2c", icon: "🎩" },
  sciarperia: { wall: "#3b5b8f", trim: "#1f3357", icon: "🧣" },
};
const signParts = (name) => { const m = name.match(/^(\S+)\s*(?:"([^"]*)")?/); return [m ? m[1] : name, m && m[2] ? m[2] : ""]; };

function house(shop, cx, onEnter) {
  const c = HOUSE[shop.id] || HOUSE.valigeria;
  const [title, motto] = signParts(shop.name);
  const g = s("g", { class: "house", id: `house-${shop.id}`, "data-testid": `house-${shop.id}`, role: "link", tabindex: "0",
    "aria-label": `Entra: ${shop.name}`, transform: `translate(${cx} 0)` });
  g.append(
    s("rect", { x: -110, y: 130, width: 220, height: 135, fill: c.wall }),
    ...[150, 172, 194, 216, 238].map((y) => s("line", { x1: -110, x2: 110, y1: y, y2: y, stroke: c.trim, "stroke-opacity": ".35", "stroke-width": 2 })),
    s("path", { d: "M-132 136 L0 50 L132 136 Z", fill: "#5b3a24" }),
    ...[-90, -45, 0, 45, 90].map((x) => s("path", { d: `M${x} ${136 - (90 - Math.abs(x)) * 0.62} L${x} 136`, stroke: "#3f2717", "stroke-width": 2, "stroke-opacity": ".5" })),
    s("path", { d: "M-78 98 L0 46 L78 98 Q60 90 44 102 Q26 90 10 104 Q-8 92 -26 102 Q-44 90 -60 100 Z", fill: "#f8fafc" }),
    s("path", { d: "M-134 137 Q-116 131 -98 139 Q-80 131 -62 139 Q-44 131 -26 139 Q-8 131 10 139 Q28 131 46 139 Q64 131 82 139 Q100 131 118 139 L134 137", stroke: "#f8fafc", "stroke-width": 7, fill: "none", "stroke-linecap": "round" }),
    s("rect", { x: -78, y: 62, width: 22, height: 40, fill: "#6b7280" }), s("rect", { x: -82, y: 56, width: 30, height: 11, rx: 4, fill: "#f8fafc" }),
    s("circle", { class: "smoke", cx: -67, cy: 46, r: 8, fill: "#cbd5e1" }), s("circle", { class: "smoke s2", cx: -62, cy: 30, r: 6, fill: "#cbd5e1" }),
    // the wooden sign
    s("line", { x1: -60, y1: 140, x2: -60, y2: 152, stroke: "#3f2a1a", "stroke-width": 3 }), s("line", { x1: 60, y1: 140, x2: 60, y2: 152, stroke: "#3f2a1a", "stroke-width": 3 }),
    s("rect", { x: -92, y: 150, width: 184, height: motto ? 46 : 34, rx: 7, fill: "#a26a3c", stroke: "#5b3a1e", "stroke-width": 3 }),
    s("line", { x1: -86, x2: 86, y1: 164, y2: 164, stroke: "#7c4a26", "stroke-opacity": ".5" }), s("line", { x1: -86, x2: 86, y1: 182, y2: 182, stroke: "#7c4a26", "stroke-opacity": ".5" }),
    s("path", { d: "M-92 152 Q-70 146 -50 151 Q-20 145 0 150 Q30 145 60 151 Q80 146 92 152 L92 156 L-92 156 Z", fill: "#f8fafc" }),
    s("text", { x: 0, y: 174, "text-anchor": "middle", class: "house-sign", "data-testid": "house-sign" }, title),
    motto ? s("text", { x: 0, y: 190, "text-anchor": "middle", class: "house-motto" }, `«${motto}»`) : null,
    // windows and door
    ...[-78, 48].map((x) => s("g", {}, s("rect", { x, y: 205, width: 32, height: 30, rx: 3, fill: "#fcd34d", class: "window" }),
      s("path", { d: `M${x + 16} 205 V235 M${x} 220 H${x + 32}`, stroke: c.trim, "stroke-width": 3 }),
      s("rect", { x: x - 3, y: 232, width: 38, height: 7, rx: 3, fill: "#f8fafc" }))),
    s("rect", { class: "door", x: -22, y: 205, width: 44, height: 60, rx: 20, fill: "#fbbf24" }),
    s("rect", { class: "door-wood", x: -22, y: 205, width: 44, height: 60, rx: 20, fill: c.trim }),
    s("circle", { cx: 0, cy: 222, r: 10, fill: "none", stroke: "#16a34a", "stroke-width": 5 }), s("circle", { cx: 0, cy: 213, r: 3, fill: "#dc2626" }),
    s("text", { x: 0, y: 252, "text-anchor": "middle", "font-size": 16 }, c.icon),
    // garland under the roof
    ...Array.from({ length: 9 }, (_, i) => s("circle", { class: `bulb b${i % 3}`, cx: -96 + i * 24, cy: 144 + (i % 2) * 4, r: 3.5 })),
  );
  const go = () => onEnter(shop, cx);
  g.addEventListener("click", go);
  g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
  return g;
}

function bugBack(color) {
  // your Bugmon seen from behind: no face, just antennae, shell and legs
  return s("g", { class: "bug-back", id: "bug-back", "data-testid": "bug-back" },
    s("ellipse", { cx: 0, cy: 54, rx: 46, ry: 9, fill: "#0f172a", opacity: ".25" }),
    ...[-1, 1].flatMap((k) => [12, 26, 40].map((y) => s("path", { d: `M${k * 26} ${y} q${k * 22} -4 ${k * 30} 8`, stroke: "#e2e8f0", "stroke-width": 4, fill: "none", "stroke-linecap": "round" }))),
    s("ellipse", { cx: 0, cy: 26, rx: 32, ry: 30, fill: color, stroke: "#0f172a", "stroke-opacity": ".35", "stroke-width": 2 }),
    s("path", { d: "M0 -2 V55", stroke: "#0f172a", "stroke-opacity": ".35", "stroke-width": 3 }),
    s("circle", { cx: 0, cy: -12, r: 18, fill: color, stroke: "#0f172a", "stroke-opacity": ".35", "stroke-width": 2 }),
    s("path", { d: "M-8 -26 q-10 -20 -22 -22 M8 -26 q10 -20 22 -22", stroke: "#334155", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }),
    s("circle", { cx: -30, cy: -48, r: 4, fill: "#334155" }), s("circle", { cx: 30, cy: -48, r: 4, fill: "#334155" }));
}

function village(shops, abeteActive, color) {
  const W = 960, H = 400;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "village", id: "village", "data-testid": "village", role: "img", "aria-label": "Il villaggio dell'Emporio" });
  const bug = bugBack(color);
  const bugPos = (x, y, k) => bug.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
  const xs = [170, 480, 790];
  const enter = (shop, cx) => {
    svg.classList.add("entering");
    bugPos(cx, 300, 0.45);
    setTimeout(() => { window.location.hash = `#/emporio/${shop.id}`; }, 650);
  };
  const tree = s("g", { class: `abete${abeteActive ? " wiggle" : ""}`, id: "abete", "data-testid": "abete", role: "button", "aria-label": "Abete del villaggio", transform: "translate(325 0)" },
    s("rect", { x: -7, y: 262, width: 14, height: 22, fill: "#78350f" }),
    s("path", { d: "M0 150 L-34 205 L-18 205 L-42 245 L-22 245 L-50 272 L50 272 L22 245 L42 245 L18 205 L34 205 Z", fill: "#166534" }),
    s("path", { d: "M-34 205 Q0 214 34 205 M-42 245 Q0 254 42 245 M-50 272 Q0 280 50 272", stroke: "#f8fafc", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }),
    s("path", { d: "M0 138 l5 10 l11 1 l-8 7 l3 11 l-11 -6 l-11 6 l3 -11 l-8 -7 l11 -1 Z", fill: "#facc15" }),
    ...[[-14, 196, "#ef4444"], [16, 228, "#60a5fa"], [-22, 258, "#facc15"], [24, 262, "#ef4444"], [4, 236, "#facc15"]].map(([x, y, f]) => s("circle", { cx: x, cy: y, r: 4.5, fill: f })));
  tree.addEventListener("click", async () => {
    try { abeteGame(await api("/emporio/abete/start", { method: "POST" })); } catch { /* it's just a tree */ }
  });
  // the tree falls asleep again after a while: look again every 20 seconds (only while this page is shown)
  const look = setInterval(async () => {
    if (!svg.isConnected) { clearInterval(look); return; }
    if (document.hidden) return;
    try { tree.classList.toggle("wiggle", (await api("/emporio/lights")).lights); } catch { /* next time */ }
  }, 20000);
  svg.append(
    s("defs", {}, s("linearGradient", { id: "sky", x1: 0, y1: 0, x2: 0, y2: 1 }, s("stop", { offset: "0", "stop-color": "#0b1638" }), s("stop", { offset: "1", "stop-color": "#28407a" }))),
    s("rect", { width: W, height: H, fill: "url(#sky)" }),
    s("circle", { cx: 880, cy: 60, r: 26, fill: "#fef9c3" }), s("circle", { cx: 892, cy: 52, r: 24, fill: "#14234f" }),
    ...Array.from({ length: 26 }, (_, i) => s("circle", { cx: (i * 137) % W, cy: 12 + ((i * 53) % 110), r: i % 4 ? 1.2 : 2, fill: "#e0f2fe", opacity: ".8" })),
    s("path", { d: `M0 250 Q160 205 330 240 T640 232 T${W} 238 V${H} H0 Z`, fill: "#c7d7ee" }),
    s("path", { d: `M0 280 Q240 262 480 276 T${W} 272 V${H} H0 Z`, fill: "#f1f5f9" }),
    s("path", { d: "M480 400 Q470 340 480 286", stroke: "#cbd5e1", "stroke-width": 46, fill: "none", "stroke-linecap": "round", opacity: ".7" }),
    ...shops.map((sh, i) => house(sh, xs[i], enter)),
    tree,
    s("g", { transform: "translate(635 0)" }, s("circle", { cx: 0, cy: 270, r: 20, fill: "#f8fafc" }), s("circle", { cx: 0, cy: 240, r: 14, fill: "#f8fafc" }),
      s("path", { d: "M0 240 l14 3 l-14 3 Z", fill: "#f97316" }), s("circle", { cx: -5, cy: 236, r: 2, fill: "#0f172a" }), s("circle", { cx: 5, cy: 236, r: 2, fill: "#0f172a" }),
      s("path", { d: "M-14 252 H14", stroke: "#dc2626", "stroke-width": 5 })),
    bug,
    s("g", { class: "flakes" }, ...Array.from({ length: 40 }, (_, i) => s("circle", { class: `flake f${i % 4}`, cx: (i * 97) % W, cy: -10 - (i * 31) % 120, r: 1.5 + (i % 3), fill: "#fff" }))),
  );
  bugPos(480, 318, 1.15);
  return h("div", { class: "village-wrap" }, svg, h("p", { class: "muted small village-hint" }, "Scegli un negozio: clicca una casetta per entrare."));
}

// --- Bottega: the village, then one shop with its stalls ------------------------------------------------------
async function bottega() {
  const [data, team] = await Promise.all([api("/emporio"), api("/team").catch(() => [])]);
  const color = (team[0] && team[0].species && team[0].species.color) || "#a3e635";
  return [h("div", { class: "toolbar" }, coinsBadge(data.coins), h("p", { class: "muted small" }, `Punti della tua squadra: ${data.squad_points}`)),
    cassetta(data.cassetta), village(data.shops, data.lights, color)];
}

async function negozio(shopId) {
  const data = await api(`/emporio?shop=${shopId}`);
  const coins = coinsBadge(data.coins);
  const box = h("div", { class: "shop-inside", id: "shops", testid: "shops" });
  const draw = (d) => {
    const shop = d.shops.find((x) => x.id === shopId);
    const [title, motto] = signParts(shop.name);
    const stalls = [];
    for (let i = 0; i < shop.items.length; i += 3) stalls.push(shop.items.slice(i, i + 3));
    box.replaceChildren(h("section", { class: `shop shop-${shop.id}`, id: `shop-${shop.id}`, testid: `shop-${shop.id}` },
      h("div", { class: "shop-sign" }, h("h2", { class: "shop-name", testid: "shop-name" }, title), motto ? h("p", { class: "shop-motto" }, `«${motto}»`) : null),
      h("div", { class: "garland", "aria-hidden": "true" }, ...Array.from({ length: 18 }, (_, i) => h("span", { class: `bulb b${i % 3}` }))),
      ...stalls.map((row, n) => h("div", { class: "stall", testid: "stall" },
        h("div", { class: "awning", "aria-hidden": "true" }),
        h("div", { class: "stall-goods" }, row.map((it) => {
          const buy = h("button", { type: "button", class: "btn btn-primary", id: `buy-${it.id}`, testid: "buy", disabled: it.locked }, it.locked ? `🔒 ${it.lock} punti` : `Compra · ${it.price} 🪙`);
          buy.addEventListener("click", async () => {
            try {
              const r = await api("/emporio/buy", { method: "POST", body: { item_id: it.id } });
              toast(r.message, "ok");
              draw(await api("/emporio"));
            } catch (err) { toast(err.message, "error"); }
          });
          return h("article", { class: `item${it.christmas ? " xmas" : ""}`, id: `item-${it.id}`, testid: "item", "data-id": it.id, "data-kind": it.kind },
            h("span", { class: "price-tag", testid: "price" }, `${it.price} 🪙`),
            h("div", { class: "item-art" }, accessory(it)), h("h3", {}, it.christmas ? `🎄 ${it.name}` : it.name),
            h("p", { class: `muted small item-desc${it.nowrap ? " nowrap" : ""}`, testid: "item-desc" }, it.description),
            it.sold_out ? h("span", { class: "tag sold-out", testid: "sold-out" }, "Esaurito") : null,
            h("p", { class: "muted small owned", testid: "owned" }, `Posseduti: ${it.owned}`),
            buy);
        })),
        h("div", { class: "stall-counter", "aria-hidden": "true" })))));
  };
  draw(data);
  return [h("div", { class: "toolbar" }, h("a", { href: "#/emporio", class: "btn btn-ghost", id: "back-village", testid: "back-village" }, "← Torna al villaggio"), coins,
    h("p", { class: "muted small" }, `Punti della tua squadra: ${data.squad_points}`)), box];
}

// --- Armadio -----------------------------------------------------------------------------------------------------
async function armadio() {
  const [data, all] = await Promise.all([api("/emporio/armadio"), api("/emporio/items")]);
  const items = Object.fromEntries(all.map((i) => [i.id, i]));
  const owned = Object.fromEntries(data.items.map((i) => [i.id, i.count]));
  let picked = null;
  const outfits = Object.fromEntries(data.team.map((b) => [b.id, { ...b.outfit, scarf: b.outfit.scarf || scarves[b.id] || null }]));
  const wornList = (o) => [...(o.hat || []), o.scarf, o.bag].filter(Boolean);
  const wornCount = (id) => Object.values(outfits).reduce((n, o) => n + wornList(o).filter((x) => x === id).length, 0);
  const wear = async (bugmonId, itemId) => {
    if (itemId === LOST_SCARF) { // this one lives only in the page
      if (scarves[bugmonId] === itemId) { toast(`${items[itemId].name}: ce l'ha già.`, "info"); return; }
      if (wornCount(itemId) >= (owned[itemId] || 0)) {
        const other = Object.keys(scarves).find((k) => scarves[k] === itemId && k !== bugmonId);
        if (other) { delete scarves[other]; outfits[other] = { ...outfits[other], scarf: null }; }
      }
    }
    try {
      const r = await api("/emporio/wear", { method: "POST", body: { bugmon_id: bugmonId, item_id: itemId } });
      if (items[itemId].kind === "scarf") { if (itemId === LOST_SCARF) scarves[bugmonId] = itemId; else delete scarves[bugmonId]; }
      outfits[bugmonId] = { ...r.outfit, scarf: r.outfit.scarf || scarves[bugmonId] || null };
      if (r.moved_from) outfits[r.moved_from.bugmon_id] = { ...r.moved_from.outfit, scarf: r.moved_from.outfit.scarf || scarves[r.moved_from.bugmon_id] || null };
      toast(r.message, "ok");
      redraw();
    } catch (err) { toast(err.message, "error"); }
  };
  const takeOff = async (bugmonId, itemId) => {
    try {
      const r = await api("/emporio/takeoff", { method: "POST", body: { bugmon_id: bugmonId, item_id: itemId } });
      if (scarves[bugmonId] === itemId) delete scarves[bugmonId];
      outfits[bugmonId] = { ...r.outfit, scarf: r.outfit.scarf || scarves[bugmonId] || null };
      toast(r.message, "ok");
      redraw();
    } catch (err) { toast(err.message, "error"); }
  };
  const dropped = (e) => (e.dataTransfer.getData("text/plain") || "").split(":");

  const zone = h("div", { class: "takeoff-zone", id: "takeoff-zone", testid: "takeoff-zone" }, "🗄️ Trascina qui un oggetto da un Bugmon: lo togli e lo riponi nell'armadio");
  zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("drop"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drop"));
  zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("drop"); const [k, b, id] = dropped(e); if (k === "off" && id) takeOff(b, id); });
  zone.addEventListener("click", () => { if (picked && picked.from) { takeOff(picked.from, picked.id); picked = null; } });

  const team = h("div", { class: "grid dress-team", id: "dress-team", testid: "dress-team" });
  const drawTeam = () => team.replaceChildren(...data.team.map((b) => {
    const art = dress(sprite(b.species, { size: 130 }), outfits[b.id], items);
    const chips = wornList(outfits[b.id]).map((id) => {
      const chip = h("span", { class: `worn-chip${picked && picked.from === b.id && picked.id === id ? " picked" : ""}`, testid: "worn-item", "data-id": id,
        draggable: "true", title: `${items[id].name}: trascinalo via per toglierlo` }, accessory(items[id], 30));
      chip.addEventListener("dragstart", (e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", `off:${b.id}:${id}`); zone.classList.add("ready"); });
      chip.addEventListener("dragend", () => zone.classList.remove("ready"));
      chip.addEventListener("click", (e) => { e.stopPropagation(); picked = picked && picked.from === b.id && picked.id === id ? null : { from: b.id, id }; redraw(); });
      return chip;
    });
    const slot = h("article", { class: "card dress-slot", id: `dress-${b.id}`, testid: "dress-slot", "data-id": b.id }, art, h("h3", {}, b.nickname || b.species.name),
      h("div", { class: "worn", testid: "worn" }, ...(chips.length ? chips : [h("span", { class: "muted small" }, "Niente addosso")])));
    slot.addEventListener("dragover", (e) => { e.preventDefault(); slot.classList.add("drop"); });
    slot.addEventListener("dragleave", () => slot.classList.remove("drop"));
    slot.addEventListener("drop", (e) => {
      e.preventDefault(); slot.classList.remove("drop");
      const [k, from, id] = dropped(e);
      if (k === "item" && id) wear(b.id, id);
      if (k === "off" && id && from !== b.id) wear(b.id, id); // from one Bugmon to another: it moves
    });
    slot.addEventListener("click", () => {
      if (!picked) return;
      const p = picked; picked = null;
      if (!p.from) wear(b.id, p.id); else if (p.from !== b.id) wear(b.id, p.id); else redraw();
    });
    return slot;
  }));
  const shelf = h("div", { class: "grid wardrobe", id: "wardrobe", testid: "wardrobe" });
  const drawItems = () => shelf.replaceChildren(...(data.items.length ? data.items.map((it) => {
    const movable = it.id !== "trolley-rosso";
    const freeN = Math.max(0, it.count - wornCount(it.id));
    const card = h("article", { class: `card ward-item${picked && !picked.from && picked.id === it.id ? " picked" : ""}`, id: `ward-${it.id}`, testid: "ward-item", "data-id": it.id, draggable: movable ? "true" : "false" },
      accessory(it, 60), h("p", { class: "small" }, it.name), h("span", { class: "tag" }, `x${it.count}`),
      h("span", { class: "muted small ward-free", testid: "ward-free" }, freeN ? `${freeN} nell'armadio` : "tutti addosso"));
    if (movable) {
      card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", `item::${it.id}`));
      card.addEventListener("click", () => { picked = picked && !picked.from && picked.id === it.id ? null : { id: it.id }; drawItems(); });
    }
    return card;
  }) : [h("p", { class: "muted" }, "L'armadio è vuoto: passa dalla Bottega.")]));
  const redraw = () => { zone.classList.toggle("ready", !!(picked && picked.from)); drawTeam(); drawItems(); };
  const off = h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", id: "undress-all", testid: "undress-all" }, "Togli tutto");
  off.addEventListener("click", async () => {
    try {
      await api("/emporio/undress", { method: "POST", body: {} });
      Object.keys(scarves).forEach((k) => delete scarves[k]);
      const fresh = await api("/emporio/armadio");
      fresh.team.forEach((b) => { outfits[b.id] = { ...b.outfit, scarf: null }; });
      redraw();
      toast("Vestiti tolti.", "ok");
    } catch (err) { toast(err.message, "error"); }
  });
  redraw();
  return [h("div", { class: "toolbar" }, coinsBadge(data.coins),
      h("p", { id: "wardrobe-count", testid: "wardrobe-count" }, `Oggetti nell'armadio: ${data.total}`), off),
    h("p", { class: "muted small" }, "Trascina un oggetto su un Bugmon, oppure clicca l'oggetto e poi il Bugmon. Ogni copia può stare su un solo Bugmon: se la metti a un altro, si sposta."),
    shelf, h("h2", {}, "La tua squadra"), zone, team];
}

// --- Traguardi ---------------------------------------------------------------------------------------------------
async function traguardi() {
  const data = await api("/emporio/traguardi");
  return [h("div", { class: "toolbar" }, coinsBadge(data.coins), h("p", { class: "muted small" }, `Giorni in cui sei entrato: ${data.login_days}`)),
    h("p", { class: "card notice", id: "daily-rule", testid: "daily-rule" }, "🎁 ", data.rule, " Un traguardo raggiunto oggi si incassa domani, alla prima entrata."),
    cassetta(data.cassetta),
    h("div", { class: "grid achievements", id: "achievements", testid: "achievements" }, data.achievements.map((a) =>
      h("article", { class: `card achievement${a.unlocked ? " done" : ""}`, id: `ach-${a.id}`, testid: "achievement", "data-id": a.id, "data-status": a.status },
        h("h3", {}, `${a.unlocked ? "🏆" : "🔒"} ${a.name}`), h("p", { class: "muted small" }, a.description),
        h("div", { class: "bar ach-bar", testid: "ach-bar" }, h("span", { style: { width: `${a.percent}%` } })),
        h("p", { class: "small" }, `${a.value} / ${a.target} · ${a.percent}%`),
        h("p", { class: "small" }, `+${a.coins} 🪙 · ${a.status}`))))];
}

export async function emporioView(sub = "") {
  const active = sub === "armadio" ? "armadio" : sub === "traguardi" ? "traguardi" : "bottega";
  const shop = active === "bottega" && HOUSE[sub] ? sub : null;
  const body = active === "armadio" ? await armadio() : active === "traguardi" ? await traguardi() : shop ? await negozio(shop) : await bottega();
  return page("emporio", "🎄 Emporio Natalizio", tabs(active),
    h("p", { class: "muted small" }, "I Bug Coin non sono punti della gara: si prendono ogni giorno alla prima entrata e si spendono qui."), ...body.filter(Boolean));
}
