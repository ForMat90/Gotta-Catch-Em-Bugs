// Every Bugmon is drawn from code: a little insect coloured by species, with a symbol for its type.
const SYMBOL = { LOGIC: "?", MEMORY: "▦", CONCURRENCY: "⇄", NETWORK: "⌁", UI: "▭", CHAOS: "✶" };
const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

export function sprite(species, { size = 120, flip = false } = {}) {
  const svg = el("svg", { viewBox: "0 0 120 120", width: size, height: size, class: "sprite", role: "img",
    "aria-label": species.name, "data-testid": `sprite-${species.slug}` });
  const g = el("g", { transform: flip ? "translate(120 0) scale(-1 1)" : "" });
  const color = species.color || "#a3e635";
  const legendary = species.rarity === "LEGENDARY";

  if (legendary) g.append(el("circle", { cx: 60, cy: 64, r: 52, fill: "none", stroke: "#f472b6", "stroke-width": 3, "stroke-dasharray": "6 6", class: "halo" }));
  for (const y of [58, 72, 86]) {
    g.append(el("path", { d: `M38 ${y} q-14 -4 -22 6`, stroke: "#cbd5e1", "stroke-width": 4, fill: "none", "stroke-linecap": "round" }));
    g.append(el("path", { d: `M82 ${y} q14 -4 22 6`, stroke: "#cbd5e1", "stroke-width": 4, fill: "none", "stroke-linecap": "round" }));
  }
  g.append(el("path", { d: "M50 30 q-6 -16 -16 -18", stroke: "#cbd5e1", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }));
  g.append(el("path", { d: "M70 30 q6 -16 16 -18", stroke: "#cbd5e1", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }));
  g.append(el("circle", { cx: 34, cy: 12, r: 4, fill: color }));
  g.append(el("circle", { cx: 86, cy: 12, r: 4, fill: color }));
  g.append(el("ellipse", { cx: 60, cy: 72, rx: 28, ry: 32, fill: color, stroke: "#0f172a", "stroke-width": 4 }));
  g.append(el("path", { d: "M60 42 V104", stroke: "#0f172a", "stroke-width": 2, opacity: 0.35 }));
  g.append(el("circle", { cx: 60, cy: 38, r: 16, fill: color, stroke: "#0f172a", "stroke-width": 4 }));
  g.append(el("circle", { cx: 54, cy: 36, r: 4.5, fill: "#fff" }));
  g.append(el("circle", { cx: 66, cy: 36, r: 4.5, fill: "#fff" }));
  g.append(el("circle", { cx: 55, cy: 37, r: 2, fill: "#0f172a" }));
  g.append(el("circle", { cx: 67, cy: 37, r: 2, fill: "#0f172a" }));
  const text = el("text", { x: 60, y: 82, "text-anchor": "middle", "font-size": 22, "font-weight": 700, fill: "#0f172a", "font-family": "monospace" });
  text.textContent = SYMBOL[species.type] || "?";
  g.append(text);
  svg.append(g);
  return svg;
}
