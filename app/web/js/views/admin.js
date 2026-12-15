import { screenshotButton } from "./shot.js";
import { api } from "../api.js";
import { fmtTime, h, page, toast, SQUAD_LABEL } from "../ui.js";

export async function adminView() {
  const root = h("div", { id: "admin-root" });
  const draw = async () => {
    const [cfg, pending, confirmed, legendary] = await Promise.all([api("/admin/contest"), api("/admin/reports", { query: { status: "PENDING" } }),
      api("/admin/reports", { query: { status: "CONFIRMED" } }), api("/legendary")]);
    const bugs = await api("/admin/bugs");
    const kindLabel = { f: "Funzionale / visivo", c: "Carico", b: "🎁 Bonus" };
    const phase = h("select", { id: "admin-phase", name: "admin-phase", class: "input", testid: "admin-phase" },
      Object.entries(cfg.phases).map(([k, v]) => h("option", { value: k, selected: Number(k) === cfg.phase }, v)));
    const tlInputs = Object.keys(SQUAD_LABEL).filter((k) => k in cfg.tl).map((k) =>
      h("label", { class: "field" }, `TL · ${SQUAD_LABEL[k]}`, h("input", { type: "number", step: cfg.tl_step, min: 0, class: "input tl-input", id: `admin-tl-${k}`, name: k, value: cfg.tl[k] })));
    const tlLeft = h("p", { class: "muted small", id: "admin-tl-left", testid: "admin-tl-left" });
    // The TL has 500 points in all: every field can take at most what the others left free.
    const balanceTl = (changed) => {
      const fields = tlInputs.map((l) => l.querySelector("input"));
      const total = cfg.tl_total, step = cfg.tl_step;
      if (changed) {
        const others = fields.filter((f) => f !== changed).reduce((a, f) => a + Number(f.value || 0), 0);
        let v = Math.max(0, Math.floor(Number(changed.value || 0) / step) * step);
        changed.value = Math.min(v, total - others);
      }
      const used = fields.reduce((a, f) => a + Number(f.value || 0), 0);
      fields.forEach((f) => { f.max = Number(f.value || 0) + (total - used); });
      tlLeft.textContent = `Il TL distribuisce ${total} punti in totale, a blocchi di ${step}. Ne restano ${total - used} da assegnare.`;
    };
    tlInputs.forEach((l) => l.querySelector("input").addEventListener("input", (e) => balanceTl(e.target)));
    balanceTl();
    const bonusInputs = Object.keys(SQUAD_LABEL).filter((k) => k in cfg.bonus).map((k) =>
      h("label", { class: "field" }, `Presentazione · ${SQUAD_LABEL[k]}`, h("input", { type: "number", step: 10, min: 0, max: cfg.bonus_max, class: "input", id: `admin-bonus-${k}`, name: k, value: cfg.bonus[k],
        oninput: (e) => { e.target.value = Math.max(0, Math.min(cfg.bonus_max, Number(e.target.value || 0))); } })));
    const save = async () => {
      const read = (inputs) => Object.fromEntries(inputs.map((l) => { const i = l.querySelector("input"); return [i.name, Number(i.value || 0)]; }));
      try {
        await api("/admin/contest", { method: "PUT", body: { phase: Number(phase.value), tl: read(tlInputs), bonus: read(bonusInputs) } });
        toast("Impostazioni salvate.", "ok");
        draw();
      } catch (err) { toast(err.message, "error"); }
    };
    const decide = (id, action) => async () => {
      try { await api(`/admin/reports/${id}/${action}`, { method: "POST" }); toast({ approve: "Approvata.", reject: "Respinta.", revoke: "Annullata: -2 punti, il bug torna libero." }[action]); draw(); }
      catch (err) { toast(err.message, "error"); }
    };
    const call = (path, body, msg) => async () => {
      try { await api(path, { method: "POST", body }); toast(msg, "ok"); draw(); } catch (err) { toast(err.message, "error"); }
    };
    const danger = (label, path, msg) => {
      const confirm = h("span", { hidden: true }, " Sicuro? ",
        h("button", { type: "button", class: "btn btn-danger", onclick: call(path, undefined, msg) }, "Sì"));
      return h("span", {}, h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", onclick: () => { confirm.hidden = false; } }, label), confirm);
    };
    root.replaceChildren(
      h("section", { class: "card form form-wide" }, h("h2", {}, "Gara"),
        h("label", { class: "field" }, "Fase", phase),
        h("div", { class: "grid grid-3" }, tlInputs), tlLeft,
        h("div", { class: "grid grid-3" }, bonusInputs),
        h("p", { class: "muted small" }, `Bonus della presentazione finale: da 0 a ${cfg.bonus_max} punti per squadra, in base a come va la presentazione (chiara, ben fatta, convincente).`),
        h("button", { type: "button", class: "btn btn-primary", id: "admin-save", onclick: save }, "Salva")),
      h("section", { class: "card" }, h("h2", {}, `Prove da verificare (${pending.length})`),
        pending.length ? h("table", { class: "table" }, h("tbody", {}, pending.map((r) => h("tr", {},
          h("td", {}, fmtTime(r.created_at)), h("td", {}, SQUAD_LABEL[r.squad]), h("td", {}, `${r.section}:${r.rule}`), h("td", {}, r.title, " ", screenshotButton(r)),
          h("td", {}, r.test_name), h("td", {}, h("a", { href: r.link, target: "_blank", rel: "noopener" }, "link")), h("td", {}, `+${r.value}`),
          h("td", {}, h("button", { type: "button", class: "btn btn-primary", onclick: decide(r.id, "approve") }, "Approva"), " ",
            h("button", { type: "button", class: "btn btn-ghost", onclick: decide(r.id, "reject") }, "Respingi"))))))
          : h("p", { class: "muted" }, "Nessuna prova in attesa.")),
      h("section", { class: "card" }, h("h2", {}, `Bug confermati in Fase 1 (${confirmed.length})`),
        h("p", { class: "muted small" }, "Il sito conferma in automatico sezione e regola. Leggi la descrizione: se non corrisponde al bug, annulla la segnalazione (-2 punti alla squadra e il bug torna libero per gli altri)."),
        confirmed.length ? h("table", { class: "table", id: "admin-confirmed", testid: "admin-confirmed" }, h("tbody", {}, confirmed.map((r) => h("tr", {},
          h("td", {}, fmtTime(r.created_at)), h("td", {}, SQUAD_LABEL[r.squad]), h("td", {}, `${r.section}:${r.rule}`),
          h("td", {}, h("strong", {}, r.title), " ", screenshotButton(r), h("div", { class: "muted small pre" }, [r.steps, r.expected && `Atteso: ${r.expected}`, r.actual && `Ottenuto: ${r.actual}`].filter(Boolean).join("\n"))),
          h("td", {}, `+${r.points}`),
          h("td", {}, h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", onclick: decide(r.id, "revoke") }, "Annulla"))))))
          : h("p", { class: "muted" }, "Nessun bug confermato.")),
      h("section", { class: "card" }, h("h2", {}, `Catalogo dei bug (${bugs.filter((b) => b.found_by).length} trovati in Fase 1)`),
        h("p", { class: "muted small" }, "Solo per te: la descrizione ufficiale di ogni bug accanto alla segnalazione della squadra che l'ha preso, per controllare che corrispondano."),
        h("table", { class: "table", id: "admin-bug-catalog", testid: "admin-bug-catalog" },
          h("thead", {}, h("tr", {}, ["#", "Sezione · Regola", "Tipo", "Il bug", "Trovato da (Fase 1)", "Prove approvate (Fase 2)"].map((t) => h("th", {}, t)))),
          h("tbody", {}, bugs.map((b) => h("tr", { testid: "catalog-row", "data-found": String(!!b.found_by), class: b.found_by ? "found" : "" },
            h("td", {}, b.number), h("td", {}, h("code", {}, `${b.section} · ${b.rule}`)), h("td", {}, kindLabel[b.kind]),
            h("td", {}, b.description),
            h("td", {}, b.found_by ? [h("strong", {}, b.found_by.squad_name), h("div", { class: "muted small" }, `"${b.found_by.title}"`)] : "—"),
            h("td", {}, b.approved_for.join(", ") || "—")))))),
      h("section", { class: "card" }, h("h2", {}, "Caccia all'Heisenbug"),
        h("p", {}, `Modalità: ${legendary.mode} · ${legendary.open ? "APERTO" : "chiuso"} · evento ${legendary.event_id} · vincitori: ${legendary.winners.join(", ") || "nessuno"}`),
        h("div", { class: "actions" },
          h("button", { type: "button", class: "btn btn-primary", onclick: call("/admin/legendary/mode", { mode: "open" }, "Evento aperto.") }, "Apri ora"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "closed" }, "Evento chiuso.") }, "Chiudi"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "auto" }, "Evento in automatico.") }, "Automatico (orario)"),
          danger("Azzera vincitori", "/admin/legendary/reset", "Vincitori azzerati."))),
      h("section", { class: "card" }, h("h2", {}, "Reset"),
        h("div", { class: "actions" }, danger("Cancella giocatori e partite", "/admin/reset-game", "Gioco azzerato."),
          danger("Azzera la gara (cancella segnalazioni e punteggi)", "/admin/reset-contest", "Gara azzerata."))));
  };
  await draw();
  return page("admin", "Admin", root);
}
