// Tiny DOM helpers. Text always goes through textContent, so user input is never parsed as HTML.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "testid") el.dataset.testid = value;
    else if (key === "for") el.htmlFor = value;
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "style" && typeof value === "object") Object.assign(el.style, value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** A labelled form field: <label for> + input/select with the same id, name and data-testid. */
export function field(labelText, control, hint) {
  return h("div", { class: "field" },
    h("label", { for: control.querySelector?.("input, select, textarea")?.id || control.id, class: "field-label" }, labelText),
    control,
    hint ? h("small", { class: "field-hint", id: `${control.querySelector?.("input")?.id || control.id}-hint` }, hint) : null);
}

export function input(id, attrs = {}) {
  return h("input", { id, name: attrs.name || id, testid: id, class: "input", ...attrs });
}

// A password box with the usual eye button to show or hide what was typed.
export function withEye(control) {
  const eye = h("button", { type: "button", class: "pw-eye", id: `${control.id}-eye`, testid: `${control.id}-eye`,
    "aria-label": "Mostra la password", "aria-pressed": "false", "aria-controls": control.id }, "👁");
  eye.addEventListener("click", () => {
    const show = control.type === "password";
    control.type = show ? "text" : "password";
    eye.setAttribute("aria-pressed", String(show));
    eye.setAttribute("aria-label", show ? "Nascondi la password" : "Mostra la password");
    eye.classList.toggle("on", show);
    control.focus();
  });
  return h("div", { class: "pw-wrap" }, control, eye);
}

export function select(id, options, attrs = {}) {
  return h("select", { id, name: attrs.name || id, testid: id, class: "input", ...attrs },
    options.map(([value, label]) => h("option", { value }, label)));
}

let toastTimer;
export function toast(message, kind = "info") {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.className = `toast toast-${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

export const TYPE_LABEL = {
  LOGIC: "Logica", MEMORY: "Memoria", CONCURRENCY: "Concorrenza",
  NETWORK: "Rete", UI: "Interfaccia", CHAOS: "Caos",
};
export const RARITY_LABEL = { COMMON: "Comune", UNCOMMON: "Non comune", RARE: "Raro", LEGENDARY: "Leggendario" };
export const SQUAD_LABEL = { robot: "Robot Framework", playwright: "Playwright", performance: "k6 / JMeter", loadtest: "Load test" };

export function typeTag(type) {
  return h("span", { class: `tag type-tag type-${type.toLowerCase()}`, testid: "type-tag", "data-type": type }, TYPE_LABEL[type] || type);
}

export function rarityTag(rarity) {
  return h("span", { class: `tag rarity-tag rarity-${rarity.toLowerCase()}`, testid: "rarity-tag", "data-rarity": rarity }, RARITY_LABEL[rarity] || rarity);
}

export function errorBox(err, id = "error-message") {
  return h("p", { class: "error", id, testid: id, role: "alert" }, err.message);
}

export function page(id, title, ...children) {
  return h("section", { class: `page page-${id}`, id: `page-${id}`, testid: `page-${id}` },
    h("h1", { class: "page-title", id: "page-title", testid: "page-title" }, title), ...children);
}

export function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function fmtTime(iso) {
  try { return new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
