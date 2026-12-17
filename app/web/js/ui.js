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

// A non-company account: it proves a bug (registration accepts any email), but nobody can play with it.
export function outsiderNotice(message) {
  document.getElementById("outsider-notice")?.remove();
  const bug = `<svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
    <ellipse cx="60" cy="70" rx="30" ry="36" fill="#a3e635" stroke="#1a2e05" stroke-width="4"/>
    <line x1="60" y1="36" x2="60" y2="104" stroke="#1a2e05" stroke-width="3"/>
    <circle cx="60" cy="32" r="16" fill="#65a30d" stroke="#1a2e05" stroke-width="4"/>
    <circle cx="54" cy="29" r="4" fill="#fff"/><circle cx="66" cy="29" r="4" fill="#fff"/>
    <circle cx="55" cy="30" r="2" fill="#0f172a"/><circle cx="67" cy="30" r="2" fill="#0f172a"/>
    <path d="M50 18 L40 4 M70 18 L80 4" stroke="#1a2e05" stroke-width="4" stroke-linecap="round"/>
    <path d="M31 58 L12 48 M30 74 L8 74 M32 90 L14 102 M89 58 L108 48 M90 74 L112 74 M88 90 L106 102" stroke="#1a2e05" stroke-width="4" stroke-linecap="round"/>
    <circle cx="48" cy="62" r="5" fill="#1a2e05"/><circle cx="72" cy="80" r="6" fill="#1a2e05"/><circle cx="50" cy="90" r="4" fill="#1a2e05"/></svg>`;
  const pic = h("div", { class: "outsider-bug" }); pic.innerHTML = bug;
  const go = h("button", { type: "button", class: "btn btn-primary", id: "outsider-ok", testid: "outsider-ok" }, "Accedi con la tua utenza");
  const box = h("div", { class: "outsider-overlay", id: "outsider-notice", testid: "outsider-notice", role: "alertdialog", "aria-modal": "true" },
    h("div", { class: "card outsider-card" }, pic,
      h("h2", {}, "🐛 Hai scoperto anche questo bug!"),
      h("p", {}, message || "Il sito accetta una email che non è aziendale."),
      go));
  go.addEventListener("click", () => { box.remove(); window.location.hash = "#/login"; });
  document.body.append(box);
}
