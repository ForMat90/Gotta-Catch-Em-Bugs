const T = 16, W = 24, H = 14;

const NODES = [
  { id: "", label: "PRATO", x: 3, y: 11, color: "#a6e22e" },
  { id: "NETWORK", label: "RETE", x: 8, y: 10, color: "#4fd8ff" },
  { id: "MEMORY", label: "MEMORIA", x: 12, y: 7, color: "#ffd166" },
  { id: "LOGIC", label: "LOGICA", x: 18, y: 11, color: "#b794ff" },
  { id: "UI", label: "INTERFACCIA", x: 20, y: 5, color: "#ff6b9a" },
  { id: "CONCURRENCY", label: "CONCORRENZA", x: 14, y: 3, color: "#34d399" },
  { id: "CHAOS", label: "CAOS", x: 5, y: 3, color: "#ff5a36" },
];

const EDGES = [
  ["", "NETWORK"], ["NETWORK", "MEMORY"], ["MEMORY", "LOGIC"],
  ["LOGIC", "UI"], ["UI", "CONCURRENCY"], ["CONCURRENCY", "CHAOS"],
  ["CHAOS", ""],
];

const nodeById = Object.fromEntries(NODES.map((node) => [node.id, node]));
const key = (x, y) => `${x},${y}`;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYMAP = { w: "up", arrowup: "up", s: "down", arrowdown: "down", a: "left", arrowleft: "left", d: "right", arrowright: "right" };

function route(a, b) {
  const points = [];
  let x = a.x, y = a.y;
  while (x !== b.x) { points.push([x, y]); x += Math.sign(b.x - x); }
  while (y !== b.y) { points.push([x, y]); y += Math.sign(b.y - y); }
  points.push([b.x, b.y]);
  return points;
}

const ROUTES = EDGES.flatMap(([a, b]) => route(nodeById[a], nodeById[b]));
const ROUTE_SET = new Set(ROUTES.map(([x, y]) => key(x, y)));

function pathTo(start, goal) {
  if (!ROUTE_SET.has(key(goal[0], goal[1]))) return null;
  const previous = new Map(), queue = [[start.x, start.y]], k = key;
  previous.set(k(start.x, start.y), null);
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === goal[0] && y === goal[1]) break;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy, id = k(nx, ny);
      if (ROUTE_SET.has(id) && !previous.has(id)) {
        previous.set(id, [x, y]);
        queue.push([nx, ny]);
      }
    }
  }
  if (!previous.has(k(goal[0], goal[1]))) return null;
  const result = [];
  let cursor = goal;
  while (cursor && !(cursor[0] === start.x && cursor[1] === start.y)) {
    result.unshift(cursor);
    cursor = previous.get(k(cursor[0], cursor[1]));
  }
  return result;
}

function drawPlayer(c, x, y, dir, frame) {
  const bob = frame ? 1 : 0;
  c.fillStyle = "#0005";
  c.fillRect(x + 4, y + 14, 8, 2);
  c.fillStyle = "#263238";
  c.fillRect(x + 5, y + 10 + bob, 6, 5);
  c.fillStyle = "#3b82c4";
  c.fillRect(x + 3, y + 7 + bob, 10, 6);
  c.fillStyle = "#f7f7f2";
  c.fillRect(x + 5, y + 7 + bob, 6, 4);
  c.fillStyle = "#ef3340";
  c.fillRect(x + 3, y + 2, 10, 4);
  c.fillRect(x + 2, y + 3, 12, 2);
  c.fillStyle = "#f7f7f2";
  c.fillRect(x + 7, y + 2, 6, 3);
  c.fillStyle = "#f4c39b";
  c.fillRect(x + 5, y + 5, 6, 5);
  c.fillStyle = "#263238";
  c.fillRect(x + 6, y + 6, 1, 1);
  c.fillRect(x + 9, y + 6, 1, 1);
  c.fillStyle = "#f7f7f2";
  c.fillRect(x + 2, y + 8 + bob, 2, 5);
  c.fillRect(x + 12, y + 8 + bob, 2, 5);
  if (dir === "left") c.fillRect(x, y + 10 + bob, 2, 2);
  if (dir === "right") c.fillRect(x + 14, y + 10 + bob, 2, 2);
}

export function createWorldMap({ h, onEnter }) {
  const wrap = h("div", { class: "worldmap", id: "world-map", testid: "world-map" });
  const canvas = h("canvas", { width: W * T, height: H * T, class: "worldmap-map", "aria-label": "Mappa delle sezioni: muoviti con WASD, le frecce o toccando una sezione" });
  const hud = h("div", { class: "worldmap-hud" }, "MAPPA DELLE SEZIONI");
  wrap.append(canvas, hud);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const player = { x: 3, y: 11, px: 3 * T, py: 11 * T, dir: "down", moving: false, anim: 0 };
  let keys = new Set(), path = [], alive = true, active = true;

  function setPlayer(type) {
    const node = nodeById[type || ""] || nodeById[""];
    player.x = node.x; player.y = node.y; player.px = node.x * T; player.py = node.y * T;
    player.dir = "down"; player.moving = false; path = []; keys.clear();
  }

  function nextDir() {
    for (const keyName of [...keys].reverse()) if (KEYMAP[keyName]) return KEYMAP[keyName];
    if (path.length) {
      const [nx, ny] = path.shift();
      return Object.keys(DIRS).find((dir) => player.x + DIRS[dir][0] === nx && player.y + DIRS[dir][1] === ny);
    }
    return null;
  }

  function arrived() {
    const node = NODES.find((item) => item.x === player.x && item.y === player.y);
    if (node) {
      keys.clear(); path = [];
      onEnter(node.id);
    }
  }

  function update() {
    const tx = player.x * T, ty = player.y * T;
    if (player.px !== tx || player.py !== ty) {
      player.px += Math.sign(tx - player.px) * Math.min(2, Math.abs(tx - player.px));
      player.py += Math.sign(ty - player.py) * Math.min(2, Math.abs(ty - player.py));
      player.anim++;
      if (player.px === tx && player.py === ty) arrived();
      return;
    }
    const dir = nextDir();
    if (dir) {
      player.dir = dir;
      const [dx, dy] = DIRS[dir], nx = player.x + dx, ny = player.y + dy;
      if (ROUTE_SET.has(key(nx, ny))) {
        player.x = nx; player.y = ny; player.moving = true;
      } else player.moving = false;
    } else player.moving = false;
  }

  function draw() {
    ctx.fillStyle = "#f6dda2"; ctx.fillRect(0, 0, W * T, H * T);
    ctx.fillStyle = "#d8efaa";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(90, 0); ctx.lineTo(105, 42); ctx.lineTo(50, 68); ctx.lineTo(0, 52); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 116); ctx.lineTo(58, 96); ctx.lineTo(124, 126); ctx.lineTo(105, 224); ctx.lineTo(0, 224); ctx.fill();
    ctx.beginPath(); ctx.moveTo(230, 0); ctx.lineTo(384, 0); ctx.lineTo(384, 108); ctx.lineTo(330, 98); ctx.lineTo(276, 52); ctx.fill();
    ctx.beginPath(); ctx.moveTo(250, 224); ctx.lineTo(384, 224); ctx.lineTo(384, 126); ctx.lineTo(320, 138); ctx.lineTo(270, 180); ctx.fill();

    ctx.fillStyle = "#83d9ef";
    ctx.beginPath(); ctx.moveTo(0, 82); ctx.bezierCurveTo(62, 72, 80, 102, 54, 142); ctx.bezierCurveTo(34, 171, 0, 165, 0, 165); ctx.fill();
    ctx.beginPath(); ctx.moveTo(384, 102); ctx.bezierCurveTo(348, 112, 330, 142, 350, 168); ctx.bezierCurveTo(365, 190, 384, 190, 384, 190); ctx.fill();

    ctx.fillStyle = "#c7d0d4";
    for (const [x, y] of ROUTES) ctx.fillRect(x * T + 5, y * T + 5, 6, 6);
    ctx.fillStyle = "#f4f6f7";
    for (const [x, y] of ROUTES) ctx.fillRect(x * T + 6, y * T + 6, 4, 4);

    for (const node of NODES) {
      const x = node.x * T, y = node.y * T;
      ctx.fillStyle = "#6b7280"; ctx.fillRect(x + 2, y - 3, 12, 14);
      ctx.fillStyle = node.color; ctx.fillRect(x + 4, y - 1, 8, 8);
      ctx.fillStyle = "#263238"; ctx.fillRect(x + 6, y + 10, 4, 4);
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textAlign = "center"; ctx.fillStyle = "#263238";
      ctx.fillText(node.label, x + 8, y - 8);
      ctx.textAlign = "start";
    }

    drawPlayer(ctx, player.px, player.py - 2, player.dir, player.moving && Math.floor(player.anim / 6) % 2);
  }

  function frame() {
    if (!wrap.isConnected && wrap.dataset.mounted) alive = false;
    if (wrap.isConnected) wrap.dataset.mounted = "1";
    if (active) { update(); draw(); }
    if (alive) requestAnimationFrame(frame);
  }

  const typing = (event) => event.target.closest?.("input, textarea, select, [contenteditable]");
  const onDown = (event) => {
    const keyName = event.key.toLowerCase();
    if (!active || !KEYMAP[keyName] || typing(event)) return;
    keys.add(keyName); path = [];
    event.preventDefault();
  };
  const onUp = (event) => keys.delete(event.key.toLowerCase());
  const onBlur = () => keys.clear();
  addEventListener("keydown", onDown); addEventListener("keyup", onUp); addEventListener("blur", onBlur);

  canvas.addEventListener("pointerdown", (event) => {
    if (!active) return;
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor((event.clientX - rect.left) / rect.width * W);
    const gy = Math.floor((event.clientY - rect.top) / rect.height * H);
    const result = pathTo(player, [gx, gy]);
    if (result) path = result;
  });

  requestAnimationFrame(frame);

  return {
    el: wrap,
    show(type) { active = true; setPlayer(type); wrap.hidden = false; },
    hide() { active = false; keys.clear(); path = []; wrap.hidden = true; },
  };
}
