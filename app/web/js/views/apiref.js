import { api } from "../api.js";
import { h, page } from "../ui.js";

const METHOD_ORDER = ["get", "post", "put", "patch", "delete"];

export async function apiView() {
  const spec = await api("/openapi.json");
  const groups = {};
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const method of METHOD_ORDER.filter((m) => ops[m])) {
      const op = ops[method];
      const tag = (op.tags || ["other"])[0];
      (groups[tag] ||= []).push({ method, path, summary: op.summary || "", secured: Boolean(op.security) });
    }
  }
  return page("api", "API",
    h("div", { class: "card api-links" },
      h("p", {}, "Tutte le chiamate del gioco, con i modelli dei dati e la possibilità di provarle dal browser."),
      h("div", { class: "actions" },
        h("a", { href: "/api/docs", target: "_blank", rel: "noopener", class: "btn btn-primary", id: "open-swagger", testid: "open-swagger" }, "Apri lo Swagger"),
        h("a", { href: "/api/openapi.yml", class: "btn btn-ghost", id: "download-yaml", testid: "download-yaml", download: "gotta-catch-em-bugs.openapi.yaml" }, "Scarica il file YAML"),
        h("a", { href: "/api/openapi.json", target: "_blank", rel: "noopener", class: "btn btn-ghost", id: "open-json", testid: "open-json" }, "OpenAPI in JSON")),
      h("p", { class: "muted small" }, "Il YAML si importa in Postman, Insomnia o Bruno. Per le chiamate protette: login con POST /api/auth/login e poi Authorization: Bearer <token>."),
      h("p", { class: "muted small" }, "Test di carico: le chiamate della sezione \"load testing\" creano in un colpo tanti allenatori di prova con i loro token. GET /api/metrics mostra le richieste in corso per endpoint. Eseguiteli sulla copia locale.")),
    Object.entries(groups).map(([tag, ops]) => h("section", { class: "card", id: `api-${tag.replace(/\s+/g, "-")}`, testid: `api-group-${tag.replace(/\s+/g, "-")}` },
      h("h2", {}, tag),
      h("table", { class: "table api-table" }, h("tbody", {}, ops.map((o) => h("tr", {},
        h("td", {}, h("span", { class: `method method-${o.method}` }, o.method.toUpperCase())),
        h("td", {}, h("code", {}, o.path)), h("td", { class: "muted" }, o.summary))))))));
}
