// Tiny DOM helpers. Text always goes through textContent, so user input is never parsed as HTML.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "testid") el.dataset.testid = value;
    else if (key.startsWith("on")) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "style" && typeof value === "object") Object.assign(el.style, value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

let toastTimer;
export function toast(message, kind = "info") {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

export const TYPE_LABEL = {
  LOGIC: "Logica", MEMORY: "Memoria", CONCURRENCY: "Concorrenza",
  NETWORK: "Rete", UI: "Interfaccia", CHAOS: "Caos",
};
export const RARITY_LABEL = { COMMON: "Comune", UNCOMMON: "Non comune", RARE: "Raro", LEGENDARY: "Leggendario" };

export function typeTag(type) {
  return h("span", { class: `tag type-${type.toLowerCase()}`, testid: "type-tag" }, TYPE_LABEL[type] || type);
}

export function rarityTag(rarity) {
  return h("span", { class: `tag rarity-${rarity.toLowerCase()}`, testid: "rarity-tag" }, RARITY_LABEL[rarity] || rarity);
}

export function errorBox(err) {
  return h("p", { class: "error", testid: "error-message" }, err.message);
}

export function page(title, ...children) {
  return h("section", { class: "page" }, h("h1", { testid: "page-title" }, title), ...children);
}
