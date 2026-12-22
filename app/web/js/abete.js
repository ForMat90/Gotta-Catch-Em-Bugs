// The Abete Bug chase: maze generation and the tree's escape logic (no DOM, so it can be tested on its own).
export const N = 21;          // maze size in cells (odd)
export const TREE_MS = 170;   // the tree takes one step every TREE_MS
export const PLAYER_MS = 150; // the player can't move faster than this (held keys repeat quickly)

export function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
}

export function makeMaze(seed, size = N) {
  const rnd = rng(seed);
  const wall = Array.from({ length: size }, () => Array(size).fill(true));
  const stack = [[1, 1]];
  wall[1][1] = false;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const next = [[2, 0], [-2, 0], [0, 2], [0, -2]]
      .map(([dx, dy]) => [x + dx, y + dy, dx, dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < size - 1 && ny < size - 1 && wall[ny][nx]);
    if (!next.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = next[Math.floor(rnd() * next.length)];
    wall[y + dy / 2][x + dx / 2] = false; wall[ny][nx] = false;
    stack.push([nx, ny]);
  }
  // a few shortcuts: without them the tree is too easy to corner in a dead end
  let holes = 0;
  for (let i = 0; i < 400 && holes < 25; i++) {
    const x = 1 + Math.floor(rnd() * (size - 2)), y = 1 + Math.floor(rnd() * (size - 2));
    if (!wall[y][x] || (x % 2) === (y % 2)) continue;
    const across = x % 2 === 0 ? !wall[y][x - 1] && !wall[y][x + 1] : !wall[y - 1][x] && !wall[y + 1][x];
    if (across) { wall[y][x] = false; holes++; }
  }
  return { wall, rnd, size };
}

export const free = (wall, x, y) => y >= 0 && y < wall.length && x >= 0 && x < wall.length && !wall[y][x];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function distances(wall, from) {
  const d = wall.map((row) => row.map(() => Infinity));
  d[from.y][from.x] = 0;
  const q = [[from.x, from.y]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of DIRS) if (free(wall, x + dx, y + dy) && d[y + dy][x + dx] === Infinity) { d[y + dy][x + dx] = d[y][x] + 1; q.push([x + dx, y + dy]); }
  }
  return d;
}

// One step of the tree: it runs to the cell farthest (by path) from the player, now and then it wobbles at random.
export function fleeStep(wall, tree, me, rnd) {
  const opts = DIRS.map(([dx, dy]) => ({ x: tree.x + dx, y: tree.y + dy })).filter((p) => free(wall, p.x, p.y) && !(p.x === me.x && p.y === me.y));
  if (!opts.length) return tree;
  const d = distances(wall, me);
  // far from the player it wanders around (it never stands still for long); close by, it runs
  if (rnd() < (d[tree.y][tree.x] > 10 ? 0.55 : 0.06)) return opts[Math.floor(rnd() * opts.length)];
  // look two steps ahead, so it doesn't run into a dead end it could avoid
  const score = (p) => {
    let best = d[p.y][p.x];
    for (const [dx, dy] of DIRS) if (free(wall, p.x + dx, p.y + dy)) best = Math.max(best, d[p.y + dy][p.x + dx] - 0.5);
    return best + rnd() * 0.3;
  };
  const here = { ...tree, s: d[tree.y][tree.x] };
  const best = opts.map((p) => ({ ...p, s: score(p) })).sort((a, b) => b.s - a.s)[0];
  return best.s >= here.s ? { x: best.x, y: best.y } : tree;
}
