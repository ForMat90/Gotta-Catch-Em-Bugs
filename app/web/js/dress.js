// Accessories drawn over a Bugmon sprite (viewBox 0 0 120 120): hats on the head, scarves on the neck, bags beside it.
const NS = "http://www.w3.org/2000/svg";
const txt = (attrs, text) => { const n = el("text", attrs); n.textContent = text; return n; };
const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };

function hat(item, dy) {
  const g = el("g", { class: "acc acc-hat", "data-item": item.id, transform: `translate(0 ${dy})` });
  const c = item.color;
  switch (item.shape) {
    case "santa":
      g.append(el("path", { d: "M42 26 Q58 -6 84 6 Q72 10 76 26 Z", fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("rect", { x: 40, y: 22, width: 40, height: 8, rx: 4, fill: "#fff", stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("circle", { cx: 85, cy: 6, r: 5, fill: "#fff", stroke: "#0f172a", "stroke-width": 2 }));
      break;
    case "beanie":
      g.append(el("path", { d: "M43 28 Q43 6 60 6 Q77 6 77 28 Z", fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("rect", { x: 41, y: 22, width: 38, height: 8, rx: 3, fill: c, stroke: "#0f172a", "stroke-width": 2, opacity: 0.85 }));
      g.append(el("circle", { cx: 60, cy: 5, r: 4, fill: "#fff" }));
      break;
    case "antlers":
      for (const s of [-1, 1]) g.append(el("path", { d: `M${60 + s * 8} 24 l${s * 10} -16 m${-s * 4} 6 l${s * 8} -4 m${-s * 10} 2 l${-s * 2} -8`, stroke: c, "stroke-width": 4, fill: "none", "stroke-linecap": "round" }));
      break;
    case "elf":
      g.append(el("path", { d: "M44 28 L60 -2 L92 18 L76 28 Z", fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("circle", { cx: 93, cy: 18, r: 4, fill: "#facc15", stroke: "#0f172a", "stroke-width": 1.5 }));
      break;
    case "tophat":
      g.append(el("rect", { x: 48, y: 0, width: 24, height: 24, fill: c, stroke: "#cbd5e1", "stroke-width": 1.5 }));
      g.append(el("rect", { x: 40, y: 22, width: 40, height: 5, fill: c, stroke: "#cbd5e1", "stroke-width": 1.5 }));
      g.append(el("rect", { x: 48, y: 16, width: 24, height: 4, fill: "#a3e635" }));
      break;
    case "holly":
      g.append(el("ellipse", { cx: 60, cy: 24, rx: 20, ry: 5, fill: "none", stroke: c, "stroke-width": 5 }));
      for (const x of [46, 60, 74]) g.append(el("circle", { cx: x, cy: 20, r: 3, fill: "#dc2626" }));
      break;
    default:
      g.append(el("rect", { x: 44, y: 12, width: 32, height: 14, rx: 6, fill: c }));
  }
  return g;
}

function scarf(item, onHead) {
  const g = el("g", { class: `acc acc-scarf${onHead ? " acc-on-head" : ""}`, "data-item": item.id, transform: onHead ? "translate(0 -34)" : "" });
  const c = item.color;
  g.append(el("rect", { x: 40, y: 50, width: 40, height: 9, rx: 4, fill: c, stroke: "#0f172a", "stroke-width": 2 }));
  g.append(el("path", { d: "M70 56 l6 20 l-8 1 l-4 -19 Z", fill: c, stroke: "#0f172a", "stroke-width": 2 }));
  if (["stripes", "stripes2"].includes(item.shape)) {
    for (const x of [48, 58, 68]) g.append(el("rect", { x, y: 50, width: 4, height: 9, fill: item.shape === "stripes2" ? "#16a34a" : "#fff" }));
  }
  if (item.shape === "lights") for (const [x, f] of [[46, "#facc15"], [56, "#ef4444"], [66, "#60a5fa"], [74, "#a3e635"]]) g.append(el("circle", { cx: x, cy: 54, r: 2.5, fill: f, class: "blink" }));
  if (item.shape === "snow") for (const x of [47, 60, 73]) g.append(txt({ x, y: 58, "font-size": 8, "text-anchor": "middle", fill: "#0ea5e9" }, "❄"));
  if (item.shape === "knit") g.append(el("path", { d: "M42 54 h36", stroke: "#fff", "stroke-width": 1.5, "stroke-dasharray": "3 2" }));
  return g;
}

function bag(item) {
  const g = el("g", { class: "acc acc-bag", "data-item": item.id });
  const c = item.color;
  switch (item.shape) {
    case "backpack":
      g.append(el("rect", { x: 92, y: 66, width: 22, height: 28, rx: 6, fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("rect", { x: 96, y: 78, width: 14, height: 8, rx: 2, fill: "#0f172a", opacity: 0.25 }));
      break;
    case "trolley":
      g.append(el("rect", { x: 92, y: 74, width: 22, height: 30, rx: 4, fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("path", { d: "M98 74 V62 H108 V74", stroke: "#94a3b8", "stroke-width": 2.5, fill: "none" }));
      for (const x of [96, 110]) g.append(el("circle", { cx: x, cy: 106, r: 3, fill: "#0f172a" }));
      break;
    case "sack":
      g.append(el("path", { d: "M92 104 Q88 80 100 74 Q103 68 106 74 Q118 80 114 104 Z", fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(txt({ x: 103, y: 96, "font-size": 12, "text-anchor": "middle" }, "🎁"));
      break;
    case "bag":
      g.append(el("rect", { x: 90, y: 80, width: 26, height: 20, rx: 4, fill: c, stroke: "#a3e635", "stroke-width": 2 }));
      g.append(el("path", { d: "M96 80 q7 -10 14 0", stroke: "#a3e635", "stroke-width": 2, fill: "none" }));
      break;
    default: // suitcase
      g.append(el("rect", { x: 90, y: 78, width: 26, height: 22, rx: 3, fill: c, stroke: "#0f172a", "stroke-width": 2 }));
      g.append(el("path", { d: "M98 78 v-5 h10 v5", stroke: "#0f172a", "stroke-width": 2, fill: "none" }));
      g.append(el("path", { d: "M90 88 h26", stroke: "#0f172a", "stroke-width": 1.5, opacity: 0.5 }));
  }
  return g;
}

// Puts the outfit {hat: [ids], scarf: id, bag: id} on a sprite. items: id -> item.
export function dress(svg, outfit, items) {
  if (!outfit) return svg;
  svg.querySelectorAll(".acc").forEach((n) => n.remove());
  const root = svg.querySelector("g") || svg;
  const b = outfit.bag && items[outfit.bag];
  if (b) root.append(bag(b));
  const s = outfit.scarf && items[outfit.scarf];
  if (s) root.append(scarf(s, s.id === "sciarpa-canarino"));
  (outfit.hat || []).forEach((id, i) => { if (items[id]) root.append(hat(items[id], -i * 14)); });
  return svg;
}

// The accessory alone, for the shop and wardrobe cards.
export function accessory(item, size = 72) {
  const svg = el("svg", { viewBox: item.kind === "bag" ? "84 56 36 54" : item.kind === "scarf" ? "36 44 48 40" : "34 -6 64 40", width: size, height: size, class: "acc-preview", role: "img", "aria-label": item.name });
  svg.append(item.kind === "hat" ? hat(item, 0) : item.kind === "scarf" ? scarf(item, false) : bag(item));
  return svg;
}
