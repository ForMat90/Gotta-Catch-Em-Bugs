import { api } from "../api.js";
import { fmtTime, h, page, toast, SQUAD_LABEL } from "../ui.js";

export async function adminView() {
  const root = h("div", { id: "admin-root" });
  const draw = async () => {
    const [cfg, pending, legendary] = await Promise.all([api("/admin/contest"), api("/admin/reports", { query: { status: "PENDING" } }), api("/legendary")]);
    const phase = h("select", { id: "admin-phase", name: "admin-phase", class: "input", testid: "admin-phase" },
      Object.entries(cfg.phases).map(([k, v]) => h("option", { value: k, selected: Number(k) === cfg.phase }, v)));
    const tlInputs = Object.keys(SQUAD_LABEL).filter((k) => k in cfg.tl).map((k) =>
      h("label", { class: "field" }, `TL · ${SQUAD_LABEL[k]}`, h("input", { type: "number", step: 50, min: 0, max: 500, class: "input", id: `admin-tl-${k}`, name: k, value: cfg.tl[k] })));
    const bonusInputs = Object.keys(SQUAD_LABEL).filter((k) => k in cfg.bonus).map((k) =>
      h("label", { class: "field" }, `Bonus · ${SQUAD_LABEL[k]}`, h("input", { type: "number", step: 10, min: 0, max: 100, class: "input", id: `admin-bonus-${k}`, name: k, value: cfg.bonus[k] })));
    const save = async () => {
      const read = (inputs) => Object.fromEntries(inputs.map((l) => { const i = l.querySelector("input"); return [i.name, Number(i.value || 0)]; }));
      try {
        await api("/admin/contest", { method: "PUT", body: { phase: Number(phase.value), tl: read(tlInputs), bonus: read(bonusInputs) } });
        toast("Impostazioni salvate.", "ok");
        draw();
      } catch (err) { toast(err.message, "error"); }
    };
    const decide = (id, action) => async () => {
      try { await api(`/admin/reports/${id}/${action}`, { method: "POST" }); toast(action === "approve" ? "Approvata." : "Respinta."); draw(); }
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
        h("div", { class: "grid grid-3" }, tlInputs), h("p", { class: "muted small" }, `Il TL distribuisce ${cfg.tl_total} punti in totale, a blocchi di ${cfg.tl_step}.`),
        h("div", { class: "grid grid-3" }, bonusInputs),
        h("button", { type: "button", class: "btn btn-primary", id: "admin-save", onclick: save }, "Salva")),
      h("section", { class: "card" }, h("h2", {}, `Prove da verificare (${pending.length})`),
        pending.length ? h("table", { class: "table" }, h("tbody", {}, pending.map((r) => h("tr", {},
          h("td", {}, fmtTime(r.created_at)), h("td", {}, SQUAD_LABEL[r.squad]), h("td", {}, `${r.section}:${r.rule}`), h("td", {}, r.title),
          h("td", {}, r.test_name), h("td", {}, h("a", { href: r.link, target: "_blank", rel: "noopener" }, "link")), h("td", {}, `+${r.value}`),
          h("td", {}, h("button", { type: "button", class: "btn btn-primary", onclick: decide(r.id, "approve") }, "Approva"), " ",
            h("button", { type: "button", class: "btn btn-ghost", onclick: decide(r.id, "reject") }, "Respingi"))))))
          : h("p", { class: "muted" }, "Nessuna prova in attesa.")),
      h("section", { class: "card" }, h("h2", {}, "Caccia all'Heisenbug"),
        h("p", {}, `Modalità: ${legendary.mode} · ${legendary.open ? "APERTO" : "chiuso"} · evento ${legendary.event_id} · vincitori: ${legendary.winners.join(", ") || "nessuno"}`),
        h("div", { class: "actions" },
          h("button", { type: "button", class: "btn btn-primary", onclick: call("/admin/legendary/mode", { mode: "open" }, "Evento aperto.") }, "Apri ora"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "closed" }, "Evento chiuso.") }, "Chiudi"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "auto" }, "Evento in automatico.") }, "Automatico (orario)"),
          danger("Azzera vincitori", "/admin/legendary/reset", "Vincitori azzerati."))),
      h("section", { class: "card" }, h("h2", {}, "Reset"),
        h("div", { class: "actions" }, danger("Cancella giocatori e partite", "/admin/reset-game", "Gioco azzerato."),
          danger("Cancella segnalazioni e punteggi", "/admin/reset-contest", "Gara azzerata."))));
  };
  await draw();
  return page("admin", "Admin", root);
}
