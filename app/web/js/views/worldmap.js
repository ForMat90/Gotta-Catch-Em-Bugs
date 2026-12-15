// Gotta Catch 'Em Bugs: the world map of the Hunt page. Walk the paths to a zone and step in.
// Drawing and input only: entering a zone just opens its hunting map (same API, same bugs).
import { drawTester } from "./huntmap.js";

const T = 16, W = 24, H = 14;
const FONT = (n) => `${n}px "Press Start 2P", monospace`;

// Each zone is a little building on the map; "grotta" leads to the Legendary page.
const NODES = [
  { id: "", label: "PRATO", x: 3, y: 10, color: "#a6e22e", icon: "grass" },
  { id: "NETWORK", label: "RETE", x: 8, y: 7, color: "#4fd8ff", icon: "antenna" },
  { id: "MEMORY", label: "MEMORIA", x: 13, y: 10, color: "#ffd166", icon: "ram" },
  { id: "LOGIC", label: "LOGICA", x: 19, y: 10, color: "#b794ff", icon: "cpu" },
  { id: "UI", label: "INTERFACCIA", x: 19, y: 4, color: "#ff6b9a", icon: "screen" },
  { id: "CONCURRENCY", label: "CONCORRENZA", x: 13, y: 4, color: "#34d399", icon: "lock" },
  { id: "CHAOS", label: "CAOS", x: 4, y: 3, color: "#ff5a36", icon: "spark" },
  { id: "cave", label: "GROTTA", x: 9, y: 2, color: "#f472b6", icon: "cave" },
];
const LINKS = [["", "NETWORK"], ["NETWORK", "MEMORY"], ["MEMORY", "LOGIC"], ["LOGIC", "UI"], ["UI", "CONCURRENCY"],
  ["CONCURRENCY", "cave"], ["cave", "CHAOS"], ["CHAOS", ""], ["NETWORK", "CONCURRENCY"]];

const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
const key = (x, y) => `${x},${y}`;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYMAP = { w: "up", arrowup: "up", s: "down", arrowdown: "down", a: "left", arrowleft: "left", d: "right", arrowright: "right" };
const hash = (x, y, s = 0) => { let h = x * 374761393 + y * 668265263 + s * 982451653; h = (h ^ h >>> 13) * 1274126177; return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const px = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

// Paths: an L between linked zones (the door is the tile under each building).
const PATH = new Set();
for (const [a, b] of LINKS) {
  const A = byId[a], B = byId[b];
  let x = A.x, y = A.y + 1;
  const ty = B.y + 1;
  while (x !== B.x) { PATH.add(key(x, y)); x += Math.sign(B.x - x); }
  while (y !== ty) { PATH.add(key(x, y)); y += Math.sign(ty - y); }
  PATH.add(key(x, y));
}
const HOUSES = new Map(NODES.map((n) => [key(n.x, n.y), n])); // step up from the door into the building to enter
// Free movement on the grass: only trees, the river and the walls of the buildings block you.
const riverX = (y) => 22 - ((y * 7) % 3 === 0 ? 1 : 0);
const TREES = new Set();
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const nearNode = NODES.some((n) => Math.abs(n.x - x) <= 1 && y >= n.y - 1 && y <= n.y + 1);
  if (!PATH.has(key(x, y)) && !nearNode && x < 21 && hash(x, y, 7) <= .16) TREES.add(key(x, y));
}
const WALLS = new Set();
for (const n of NODES) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 0; dy++) if (dx || dy) WALLS.add(key(n.x + dx, n.y + dy));
const walkable = (x, y) => x >= 0 && y >= 0 && x < W && y < H && x < riverX(y) && !TREES.has(key(x, y)) && !WALLS.has(key(x, y));

function drawIcon(c, n, X, Y) { // 16x12 roof area of the building
  const col = n.color;
  if (n.icon === "grass") for (let i = 0; i < 4; i++) px(c, X + 2 + i * 3, Y + 4 + (i % 2), 2, 6, i % 2 ? "#2f7d32" : "#58c24e");
  if (n.icon === "antenna") { px(c, X + 7, Y + 1, 2, 10, "#cbd5e1"); px(c, X + 4, Y + 3, 8, 1, "#cbd5e1"); px(c, X + 7, Y, 2, 2, col); }
  if (n.icon === "ram") { px(c, X + 1, Y + 4, 14, 6, "#0f5132"); for (let i = 0; i < 3; i++) px(c, X + 2 + i * 5, Y + 5, 3, 3, "#16181d"); px(c, X + 1, Y + 10, 14, 1, col); }
  if (n.icon === "cpu") { px(c, X + 4, Y + 2, 8, 8, "#47396f"); px(c, X + 6, Y + 4, 4, 4, col); for (let i = 0; i < 3; i++) { px(c, X + 5 + i * 2, Y + 1, 1, 1, "#cbd5e1"); px(c, X + 5 + i * 2, Y + 10, 1, 1, "#cbd5e1"); } }
  if (n.icon === "screen") { px(c, X + 2, Y + 2, 12, 8, "#e8eef7"); px(c, X + 2, Y + 2, 12, 2, "#4c6ef5"); px(c, X + 7, Y + 10, 2, 2, "#94a3b8"); px(c, X + 4, Y + 6, 5, 1, col); }
  if (n.icon === "lock") { px(c, X + 5, Y + 1, 6, 2, "#9aa5b8"); px(c, X + 5, Y + 1, 2, 5, "#9aa5b8"); px(c, X + 9, Y + 1, 2, 5, "#9aa5b8"); px(c, X + 3, Y + 5, 10, 6, "#e0a526"); px(c, X + 7, Y + 7, 2, 2, "#3a2a05"); }
  if (n.icon === "spark") { px(c, X + 7, Y + 1, 2, 4, "#ffe08a"); px(c, X + 5, Y + 4, 6, 2, "#ffb347"); px(c, X + 7, Y + 6, 2, 5, "#ff5a36"); px(c, X + 3, Y + 7, 3, 2, "#ff5a36"); }
  if (n.icon === "cave") { px(c, X + 1, Y + 3, 14, 9, "#3a3148"); px(c, X + 4, Y + 6, 8, 6, "#07050a"); px(c, X + 6, Y + 4, 4, 2, "#07050a"); px(c, X + 7, Y + 8, 2, 2, col); }
}

function renderBG() {
  const bg = document.createElement("canvas"); bg.width = W * T; bg.height = H * T;
  const c = bg.getContext("2d");
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x * T, Y = y * T, n = hash(x, y, 1);
    px(c, X, Y, T, T, (x + y) & 1 ? "#6cc04a" : "#66b845");
    if (n < .2) { px(c, X + 3, Y + 6, 1, 2, "#8fd86a"); px(c, X + 4, Y + 5, 1, 2, "#8fd86a"); }
    if (n > .93) { px(c, X + 9, Y + 9, 2, 2, "#fff"); px(c, X + 10, Y + 8, 1, 1, "#ffd24a"); }
  }
  // a little river on the right, with a bridge where the path crosses
  for (let y = 0; y < H; y++) { const x = riverX(y); px(c, x * T, y * T, T * 2, T, "#3fa9d8"); px(c, x * T + 3, y * T + 5, 6, 1, "#9be3ff"); }
  for (const p of PATH) {
    const [x, y] = p.split(",").map(Number), X = x * T, Y = y * T;
    px(c, X, Y, T, T, "#e8cf8f"); px(c, X + 2 + (hash(x, y, 2) * 10 | 0), Y + 6, 2, 1, "#cdb06d"); px(c, X + 5, Y + 12, 1, 1, "#cdb06d");
  }
  // trees around, never on paths or buildings
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!TREES.has(key(x, y))) continue;
    const X = x * T, Y = y * T;
    px(c, X + 6, Y + 10, 4, 5, "#6b4226"); px(c, X + 2, Y + 2, 12, 9, "#2e8b3c"); px(c, X + 4, Y + 1, 8, 2, "#2e8b3c"); px(c, X + 4, Y + 3, 4, 3, "#47b356");
  }
  for (const n of NODES) { // building: base, roof in the zone colour, icon, door
    const X = n.x * T, Y = n.y * T;
    px(c, X - 6, Y + 2, T + 12, T - 2, "#f4f1e6"); px(c, X - 6, Y + 2, T + 12, 2, "#1a1c2c");
    px(c, X - 8, Y - 10, T + 16, 12, n.color); px(c, X - 8, Y + 1, T + 16, 2, "#1a1c2c");
    px(c, X - 6, Y + T - 1, T + 12, 2, "#1a1c2c");
    drawIcon(c, n, X, Y - 10);
    px(c, X + 5, Y + 8, 6, 8, "#1a1c2c"); px(c, X + 6, Y + 9, 4, 7, "#6b4226");
  }
  return bg;
}

export function createWorldMap({ h, onEnter }) {
  const wrap = h("div", { class: "huntmap worldmap", id: "world-map", testid: "world-map" });
  const cv = h("canvas", { width: W * T, height: H * T, class: "huntmap-map", "aria-label": "Mappa del mondo: cammina sui sentieri fino a una zona ed entra dalla porta" });
  const hud = h("div", { class: "huntmap-hud" }, "MAPPA DEL ", h("em", {}, "MONDO"));
  const pad = h("div", { class: "huntmap-pad", "aria-label": "Croce direzionale" },
    ...[["up", "▲", "u"], ["left", "◀", "l"], ["right", "▶", "r"], ["down", "▼", "d"]].map(([d, t, c]) => h("button", { type: "button", class: c, "data-d": d, "aria-label": d }, t)));
  wrap.append(h("div", { class: "huntmap-screen" }, cv, hud), pad);
  const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false;
  const bg = renderBG();
  const P = { x: 4, y: 11, px: 4 * T, py: 11 * T, dir: "down" };
  let keys = new Set(), path = [], moving = false, anim = 0, alive = true, hover = null;

  // you enter a house only by walking up into it from its doorstep
  const canStep = (fx, fy, x, y) => HOUSES.has(key(x, y)) ? (fx === x && fy === y + 1) : walkable(x, y) && !HOUSES.has(key(x, y));
  const free = (x, y) => walkable(x, y) || HOUSES.has(key(x, y));
  function place(id) { const n = byId[id ?? ""] || byId[""]; P.x = n.x; P.y = n.y + 1; P.px = P.x * T; P.py = P.y * T; P.dir = "down"; path = []; keys.clear(); }
  place("");
  function arrived() {
    const n = HOUSES.get(key(P.x, P.y)); if (!n) return;
    keys.clear(); path = []; P.y++; P.py = P.y * T; P.dir = "down"; onEnter(n.id); // back on the doorstep for next time
  }
  function nextDir() {
    for (const k of [...keys].reverse()) if (KEYMAP[k]) return KEYMAP[k];
    if (path.length) { const [nx, ny] = path.shift(); return Object.keys(DIRS).find((d) => P.x + DIRS[d][0] === nx && P.y + DIRS[d][1] === ny); }
    return null;
  }
  function update() {
    if (wrap.hidden) { moving = false; return; }
    const tx = P.x * T, ty = P.y * T;
    if (P.px !== tx || P.py !== ty) {
      P.px += Math.sign(tx - P.px) * Math.min(2, Math.abs(tx - P.px)); P.py += Math.sign(ty - P.py) * Math.min(2, Math.abs(ty - P.py));
      anim++; if (P.px === tx && P.py === ty) arrived(); return;
    }
    const d = nextDir();
    if (d) { P.dir = d; const [dx, dy] = DIRS[d]; if (canStep(P.x, P.y, P.x + dx, P.y + dy)) { P.x += dx; P.y += dy; moving = true; } else moving = false; }
    else moving = false;
  }
  function draw(t) {
    ctx.drawImage(bg, 0, 0);
    for (let y = 0; y < H; y++) { const x = 22 - ((y * 7) % 3 === 0 ? 1 : 0); px(ctx, x * T + ((t / 60 + y * 5) % 24 | 0), y * T + 10, 3, 1, "#c8f1ff"); }
    for (const n of NODES) { // label, glowing when you stand at the door or point at it
      const near = (P.x === n.x || Math.abs(P.x - n.x) === 1) && P.y === n.y + 1;
      ctx.font = FONT(6); const w = ctx.measureText(n.label).width + 8, X = n.x * T + 8 - w / 2, Y = n.y * T - 22;
      px(ctx, X - 1, Y - 1, w + 2, 11, near || hover === n ? n.color : "#1a1c2c"); px(ctx, X, Y, w, 9, "#f4f1e6");
      ctx.fillStyle = "#1a1c2c"; ctx.fillText(n.label, X + 4, Y + 7.5);
    }
    ctx.globalAlpha = .3; px(ctx, P.px + 4, P.py + 14, 8, 2, "#000"); ctx.globalAlpha = 1;
    drawTester(ctx, P.px, P.py - 2 - (moving && Math.floor(anim / 6) % 2 ? 1 : 0), P.dir, moving ? (Math.floor(anim / 6) % 2) + 1 : 0);
  }
  function frame(t) {
    if (!wrap.isConnected && wrap.dataset.mounted) { alive = false; unbind(); return; }
    if (wrap.isConnected) wrap.dataset.mounted = "1";
    update(); if (!wrap.hidden) draw(t);
    if (alive) requestAnimationFrame(frame);
  }

  // input only while this map is on screen (and never while typing)
  const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
  const onDown = (e) => { const k = e.key.toLowerCase(); if (wrap.hidden || !KEYMAP[k] || typing(e)) return; keys.add(k); path = []; e.preventDefault(); };
  const onUp = (e) => keys.delete(e.key.toLowerCase());
  const onBlur = () => keys.clear();
  addEventListener("keydown", onDown); addEventListener("keyup", onUp); addEventListener("blur", onBlur);
  function unbind() { removeEventListener("keydown", onDown); removeEventListener("keyup", onUp); removeEventListener("blur", onBlur); }
  function routeTo(gx, gy) {
    if (!free(gx, gy)) return null; // a path tile, or the house you tapped
    const prev = new Map([[key(P.x, P.y), null]]), q = [[P.x, P.y]];
    while (q.length) { const [x, y] = q.shift(); if (x === gx && y === gy) break;
      for (const [dx, dy] of Object.values(DIRS)) { const nx = x + dx, ny = y + dy, ok = canStep(x, y, nx, ny) && (!HOUSES.has(key(nx, ny)) || (nx === gx && ny === gy));
        if (ok && !prev.has(key(nx, ny))) { prev.set(key(nx, ny), [x, y]); q.push([nx, ny]); } } }
    if (!prev.has(key(gx, gy))) return null;
    const out = []; let c = [gx, gy]; while (c && !(c[0] === P.x && c[1] === P.y)) { out.unshift(c); c = prev.get(key(c[0], c[1])); }
    return out;
  }
  const tile = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * W), Math.floor((e.clientY - r.top) / r.height * H)]; };
  const nodeAt = ([gx, gy]) => NODES.find((n) => Math.abs(n.x - gx) <= 1 && gy >= n.y - 2 && gy <= n.y);
  cv.addEventListener("pointerdown", (e) => { // click a building to walk to its door, or a spot to walk there
    if (e.pointerType === "touch") return; // on phones you move with the pad under the map
    const t = tile(e), n = nodeAt(t), goal = n ? [n.x, n.y] : t;
    const out = routeTo(goal[0], goal[1]); if (out) path = out;
  });
  cv.addEventListener("pointermove", (e) => { hover = nodeAt(tile(e)) || null; cv.style.cursor = hover ? "pointer" : "default"; });
  pad.querySelectorAll("button").forEach((b) => {
    const k = { up: "arrowup", down: "arrowdown", left: "arrowleft", right: "arrowright" }[b.dataset.d];
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); keys.add(k); path = []; });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => keys.delete(k)));
  });
  requestAnimationFrame(frame);

  return {
    el: wrap,
    /** Shows the world map with the tester at the door of the zone they come from. */
    show(id) { place(id); wrap.hidden = false; },
    hide() { wrap.hidden = true; keys.clear(); path = []; },
  };
}
