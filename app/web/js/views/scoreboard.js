import { api } from "../api.js";
import { fmtTime, h, page } from "../ui.js";

function squadCard(s, rank) {
  return h("article", { class: `card squad-card squad-${s.id} rank-${rank}`, id: `squad-${s.id}`, testid: `squad-${s.id}`, "data-total": s.total },
    h("div", { class: "squad-head" }, h("span", { class: "squad-rank" }, ["🥇", "🥈", "🥉"][rank - 1] || rank), h("h2", {}, s.name)),
    h("p", { class: "squad-total", testid: "squad-total" }, s.total, h("small", {}, " punti")),
    h("dl", { class: "squad-breakdown" },
      h("dt", {}, "Fase 1"), h("dd", { testid: "squad-phase1" }, `${s.phase1.points} pt · ${s.phase1.found} bug trovati · ${s.phase1.wrong} errori`),
      h("dt", {}, "Fase 2"), h("dd", { testid: "squad-phase2" }, `${s.phase2.points} pt · ${s.phase2.approved} prove approvate · ${s.phase2.pending} in verifica`),
      h("dt", {}, "Giudizio TL"), h("dd", { testid: "squad-tl" }, `${s.tl} pt`),
      h("dt", {}, "Bonus"), h("dd", { testid: "squad-bonus" }, `${s.bonus} pt`)));
}

export async function scoreboardView() {
  const root = h("div", { id: "scoreboard-root" });
  const draw = async () => {
    const sb = await api("/scoreboard");
    root.replaceChildren(
      h("div", { class: "card phase-banner", testid: "phase-banner", "data-phase": sb.phase }, `🏁 ${sb.phase_label}`),
      h("p", { class: "muted", id: "bug-progress", testid: "bug-progress" },
        `Bug funzionali e visivi già trovati: ${sb.bugs.functional_found} su ${sb.bugs.functional_total} · Bug di carico in gara: ${sb.bugs.load_total} · 🎁 Bug bonus: ${sb.bugs.hidden_bonus_found ? "trovato!" : "ancora nascosto"}`),
      h("div", { class: "grid squads", id: "squad-list", testid: "squad-list" }, sb.squads.map((s, i) => squadCard(s, i + 1))),
      h("h2", {}, "Ultime catture"),
      h("ul", { class: "list feed", id: "scoreboard-feed", testid: "scoreboard-feed" },
        sb.feed.length ? sb.feed.map((f) => h("li", { class: "card row" }, h("span", { class: "muted small" }, fmtTime(f.at)),
          h("strong", {}, f.squad), ` ha ${f.kind === "APPROVED" ? "automatizzato" : "trovato"} un bug in `, h("em", {}, f.section)))
          : [h("p", { class: "muted" }, "Ancora niente: la caccia sta per cominciare.")]),
      h("h2", {}, `Bug presi e segnalazioni sbagliate (${sb.found.filter((f) => ["CONFIRMED", "APPROVED"].includes(f.status)).length} presi · ${sb.found.filter((f) => ["WRONG", "REVOKED"].includes(f.status)).length} sbagliati)`),
      sb.found.length ? h("table", { class: "table", id: "found-bugs", testid: "found-bugs" },
        h("thead", {}, h("tr", {}, ["Quando", "Fase", "Sezione · Regola", "Squadra", "Segnalazione", "Esito", "Punti"].map((t) => h("th", {}, t)))),
        h("tbody", {}, sb.found.map((f, i) => h("tr", { id: `found-bug-${i + 1}`, testid: "found-bug", class: `status-${f.status.toLowerCase()}`, "data-status": f.status, "data-section": f.section, "data-rule": f.rule, "data-squad": f.squad },
          h("td", {}, fmtTime(f.at)), h("td", {}, f.phase), h("td", {}, h("code", {}, `${f.section} · ${f.rule}`), " ", h("span", { class: "muted small" }, f.section_name)),
          h("td", {}, f.squad_name), h("td", {}, f.title),
          h("td", {}, { CONFIRMED: "✅ Trovato", APPROVED: "🤖 Automatizzato", WRONG: "❌ Sbagliato", REVOKED: "🚫 Annullato dal TL" }[f.status]),
          h("td", { class: f.points < 0 ? "c-red" : "c-lime" }, f.points > 0 ? `+${f.points}` : `${f.points}`)))))
        : h("p", { class: "muted" }, "Nessuna segnalazione, per ora."));
  };
  await draw();
  const timer = setInterval(() => draw().catch(() => {}), 3000);
  return { node: page("scoreboard", "Tabellone", root), cleanup: () => clearInterval(timer) };
}
