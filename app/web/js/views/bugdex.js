import { api } from "../api.js";
import { h, input, page, rarityTag, select, typeTag, RARITY_LABEL, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";

function card(s) {
  return h("article", { class: `card bugmon-card rarity-border-${s.rarity.toLowerCase()}`, id: `bugdex-card-${s.slug}`, testid: `bugdex-card-${s.slug}`, "data-id": s.id, "data-type": s.type },
    h("span", { class: "dex-number", testid: "dex-number" }, `#${String(s.id).padStart(3, "0")}`),
    sprite(s),
    h("h3", { class: "bugmon-name", testid: "bugmon-name" }, s.name),
    h("div", { class: "tags" }, typeTag(s.type), rarityTag(s.rarity)),
    h("p", { class: "bugmon-description muted", testid: "bugmon-description" }, s.description),
    h("dl", { class: "stats", testid: "base-stats" },
      ...Object.entries(s.base_stats).flatMap(([k, v]) => [h("dt", {}, k.toUpperCase()), h("dd", { class: `stat stat-${k}`, testid: `stat-${k}` }, v)])),
    h("ul", { class: "move-list", testid: "move-list" },
      s.moves.map((m) => h("li", { class: "move-item", testid: `move-${m.id}` }, h("b", {}, m.name), ` · ${TYPE_LABEL[m.type]} · pot. ${m.power} · prec. ${m.accuracy}%`))));
}

function realBug(onClose) {
  const close = h("button", { type: "button", class: "btn btn-primary", id: "real-bug-close", testid: "real-bug-close" }, "Scaccialo");
  const overlay = h("div", { class: "real-bug", id: "real-bug", testid: "real-bug", role: "alertdialog", "aria-label": "Oh no! Questo è un vero bug!" },
    h("div", { class: "real-bug-art" }, sprite({ slug: "real-bug", name: "Vero bug", type: "CHAOS", color: "#e11d48" }, { size: 320 })),
    h("h2", { class: "real-bug-title" }, "Oh no! Questo è un vero bug!"),
    h("p", {}, "È scappato dal Bugdex e si è preso tutto lo schermo."), close);
  close.addEventListener("click", () => { overlay.remove(); onClose(); });
  return overlay;
}

export async function bugdexView() {
  const total = (await api("/bugdex")).length;
  const grid = h("div", { class: "grid", id: "bugdex-grid", testid: "bugdex-grid" });
  const counter = h("p", { class: "muted counter", id: "bugdex-count", testid: "bugdex-count" });
  const search = input("bugdex-search", { type: "search", placeholder: "Cerca per nome...", "aria-label": "Cerca per nome" });
  const typeFilter = select("bugdex-type-filter", [["", "Tutti i tipi"], ...Object.entries(TYPE_LABEL)], { "aria-label": "Filtra per tipo" });
  const rarityFilter = select("bugdex-rarity-filter", [["", "Tutte le rarità"], ...Object.entries(RARITY_LABEL)], { "aria-label": "Filtra per rarità" });
  let list = [];
  let bugShown = false;

  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = list.filter((s) => !q || s.name.toLowerCase().includes(q));
    grid.replaceChildren(...(shown.length ? shown.map(card) : [h("p", { class: "muted", id: "bugdex-empty", testid: "bugdex-empty" }, "Nessun Bugmon trovato.")]));
    counter.textContent = `${shown.length} di ${total} Bugmon`;
    if (!bugShown && /[^\p{L}\s'-]/u.test(q)) {
      bugShown = true;
      document.body.append(realBug(() => { bugShown = false; }));
    }
  };
  const load = async () => {
    list = await api("/bugdex", { query: { type: typeFilter.value, rarity: rarityFilter.value } });
    draw();
  };
  search.addEventListener("input", draw);
  typeFilter.addEventListener("change", load);
  rarityFilter.addEventListener("change", load);
  await load();

  return page("bugdex", "Bugdex", h("div", { class: "toolbar" }, search, typeFilter, rarityFilter, counter), grid);
}
