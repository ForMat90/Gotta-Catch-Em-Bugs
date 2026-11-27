import { api } from "../api.js";
import { h, page, rarityTag, typeTag, TYPE_LABEL } from "../ui.js";
import { sprite } from "../sprite.js";

function matches(species, query) {
  if (!query) return true;
  // Search by name, case-insensitive.
  return species.name.toLowerCase().includes(query.toLowerCase());
}

function card(s) {
  return h("article", { class: `card bugmon rarity-border-${s.rarity.toLowerCase()}`, testid: `bugdex-card-${s.slug}` },
    h("span", { class: "dex-number", testid: "dex-number" }, `#${String(s.id).padStart(3, "0")}`),
    sprite(s),
    h("h3", { testid: "bugmon-name" }, s.name),
    h("div", { class: "tags" }, typeTag(s.type), rarityTag(s.rarity)),
    h("p", { class: "muted", testid: "bugmon-description" }, s.description),
    h("dl", { class: "stats", testid: "base-stats" },
      ...Object.entries(s.base_stats).flatMap(([k, v]) => [h("dt", {}, k.toUpperCase()), h("dd", { testid: `stat-${k}` }, v)])),
    h("ul", { class: "moves", testid: "move-list" },
      s.moves.map((m) => h("li", { testid: `move-${m.id}` }, h("b", {}, m.name), ` · ${TYPE_LABEL[m.type]} · pot. ${m.power} · prec. ${m.accuracy}%`))),
  );
}

export async function bugdexView() {
  const all = await api("/bugdex");
  const grid = h("div", { class: "grid", testid: "bugdex-grid" });
  const counter = h("p", { class: "muted", testid: "bugdex-count" });
  const search = h("input", { type: "search", placeholder: "Cerca per nome...", testid: "bugdex-search" });
  const typeFilter = h("select", { testid: "bugdex-type-filter" },
    h("option", { value: "" }, "Tutti i tipi"),
    Object.entries(TYPE_LABEL).map(([value, label]) => h("option", { value }, label)));

  const draw = () => {
    const shown = all.filter((s) => matches(s, search.value.trim()) && (!typeFilter.value || s.type === typeFilter.value));
    grid.replaceChildren(...(shown.length ? shown.map(card) : [h("p", { class: "muted", testid: "bugdex-empty" }, "Nessun Bugmon trovato.")]));
    counter.textContent = `${shown.length} di ${all.length} Bugmon`;
  };
  search.addEventListener("input", draw);
  typeFilter.addEventListener("change", draw);
  draw();

  return page("Bugdex", h("div", { class: "toolbar" }, search, typeFilter, counter), grid);
}
