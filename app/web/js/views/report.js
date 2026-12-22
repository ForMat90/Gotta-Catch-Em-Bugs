import { screenshotButton, screenshotField } from "./shot.js";
import { api, session } from "../api.js";
import { field, fmtDate, h, input, page, select, toast, SQUAD_LABEL } from "../ui.js";

const STATUS = {
  CONFIRMED: "✅ Confermato", DUPLICATE: "♻️ Già trovato", WRONG: "❌ Non valido", NO_CODE: "🔑 Serve il codice", LOAD: "⚡ Bug di carico (Fase 2)",
  REVOKED: "🚫 Annullato dal TL", PENDING: "⏳ In verifica", APPROVED: "✅ Approvato", REJECTED: "❌ Respinto", OTHER_CATEGORY: "↪️ Altra categoria", OTHER_SQUAD: "↪️ Di un'altra squadra",
};

// Phase 2: the squad's list of bugs to automate. Each row takes the name of the test in the squad's repo;
// the TL checks it and approves or rejects it from the Admin page.
async function automationSection(rules, isAdmin) {
  const asSquad = select("automation-squad", Object.entries(SQUAD_LABEL).filter(([k]) => k !== "loadtest"));
  const wrap = h("div", { id: "automation", testid: "automation" });
  const proofState = (p) => p ? h("span", { class: `tag proof-${p.status.toLowerCase()}`, testid: "automation-status", "data-status": p.status },
    STATUS[p.status] || p.status, p.status === "APPROVED" ? ` +${p.points}` : "") : h("span", { class: "muted" }, "da automatizzare");
  const draw = async () => {
    const data = await api("/automation", { query: isAdmin ? { squad: asSquad.value } : {} });
    const send = (section, rule, nameInput, button) => async () => {
      button.disabled = true;
      try {
        const res = await api("/automation", { method: "POST", body: { section, rule, test_name: nameInput.value, squad: isAdmin ? asSquad.value : null } });
        toast(res.message, ["PENDING", "APPROVED"].includes(res.status) ? "ok" : "error");
        await draw();
      } catch (err) { toast(err.message, "error"); button.disabled = false; }
    };
    const rows = data.bugs.map((b, i) => {
      const p = b.proof, open = !p || ["REJECTED", "OTHER_CATEGORY", "OTHER_SQUAD"].includes(p.status);
      const name = input(`automation-test-${i}`, { placeholder: "nome del test nella vostra repo", value: open ? "" : (p.test_name || ""), disabled: !open, maxlength: 200 });
      const btn = h("button", { type: "button", class: "btn btn-primary", testid: "automation-send", disabled: !open }, p && p.status === "REJECTED" ? "Rimanda" : "Invia");
      btn.addEventListener("click", send(b.section, b.rule, name, btn));
      return h("tr", { testid: "automation-row", "data-rule": `${b.section}:${b.rule}` },
        h("td", {}, h("code", {}, `${b.section} · ${b.rule}`), b.found_by_you ? h("div", { class: "muted small" }, "trovato da voi") : null),
        h("td", {}, h("div", {}, b.rule_text), (b.found || []).length ? h("details", { class: "automation-found" },
          h("summary", {}, "Cosa avete trovato"),
          b.found.map((f) => h("div", { class: "automation-found-item" }, h("strong", {}, f.squad_name), `: ${f.title}`,
            f.expected ? h("div", { class: "small" }, h("span", { class: "muted" }, "Atteso: "), f.expected) : null,
            f.actual ? h("div", { class: "small" }, h("span", { class: "muted" }, "Ottenuto: "), f.actual) : null))) : null),
        h("td", {}, name), h("td", {}, proofState(p), p && p.status === "REJECTED" ? h("div", { class: "muted small" }, "potete correggere e rimandare") : null),
        h("td", {}, btn));
    });
    // A bug nobody reported in Phase 1 (or a load bug found only now): pick section and rule and add the test.
    const section = select("automation-new-section", [["", "Sezione"], ...rules.sections.map((s) => [s.id, s.name])]);
    const rule = select("automation-new-rule", [["", "Regola"]]);
    section.addEventListener("change", () => rule.replaceChildren(h("option", { value: "" }, "Regola"),
      ...[...rules.general, ...(rules.by_section[section.value] || [])].map((r) => h("option", { value: r.code }, `${r.code} — ${r.text}`))));
    const newName = input("automation-new-test", { placeholder: "nome del test nella vostra repo", maxlength: 200 });
    const newBtn = h("button", { type: "button", class: "btn btn-ghost", id: "automation-new-send", testid: "automation-new-send" }, "Aggiungi");
    newBtn.addEventListener("click", () => send(section.value, rule.value, newName, newBtn)());
    wrap.replaceChildren(
      h("div", { class: "card notice", id: "automation-help", testid: "automation-help" },
        h("p", {}, h("strong", {}, `Cosa dovete fare (${data.squad_name}).`), ` Questa è la lista dei bug che la vostra squadra ha trovato nella Fase 1: automatizzate questi. Per ognuno scrivete nella vostra repo un test che controlla la regola: il test deve `, h("strong", {}, "fallire"), " perché il bug c'è. Aprite \"Cosa avete trovato\" per rileggere la vostra segnalazione."),
        h("p", {}, `Poi scrivete qui il nome del test e premete Invia: il TL lo controlla nella repo e lo approva (+${data.points} punti) o lo respinge (potete correggerlo e rimandarlo). In fondo alla pagina potete aggiungere solo bug che nessuna squadra ha segnalato nella Fase 1: se sezione e regola non nascondono un bug costa −2.`)),
      rows.length ? h("table", { class: "card table", id: "automation-table", testid: "automation-table" },
        h("thead", {}, h("tr", {}, ["Bug (sezione · regola)", "Regola", "Test automatico", "Stato", ""].map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, rows))
        : h("p", { class: "card notice" }, "La vostra squadra non ha bug della sua categoria dalla Fase 1: potete aggiungere qui sotto quelli che nessuno ha segnalato."),
      h("div", { class: "card form form-wide", id: "automation-new", testid: "automation-new" },
        h("h3", {}, "Un bug che non è nella lista"),
        h("p", { class: "muted small" }, "Solo per un bug che nessuna squadra ha segnalato nella Fase 1 (per esempio un bug di carico trovato con gli script). Un bug trovato da un'altra squadra non vale; se sezione e regola non nascondono un bug, costa 2 punti."),
        field("Sezione", section), field("Regola", rule), field("Test automatico", newName), newBtn));
  };
  if (isAdmin) asSquad.addEventListener("change", draw);
  await draw();
  return h("div", {}, isAdmin ? [h("p", { class: "card notice" }, "🛠️ Sei l'admin: vedi e provi la lista di una squadra. Le approvazioni sono nel pannello Admin."), field("Squadra", asSquad)] : null, wrap);
}

export async function reportView() {
  const [rules, contest] = await Promise.all([api("/rules"), api("/contest")]);
  const isAdmin = session.role === "admin";
  // The admin can test reports even when the contest is closed: they count as Phase 1.
  const phase = isAdmin && ![1, 2].includes(contest.phase) ? 1 : contest.phase;
  const section = select("report-section", [["", "Scegli la sezione"], ...rules.sections.map((s) => [s.id, s.name])]);
  const rule = select("report-rule", [["", "Prima scegli la sezione"]]);
  section.addEventListener("change", () => {
    const list = [...rules.general, ...(rules.by_section[section.value] || [])];
    rule.replaceChildren(h("option", { value: "" }, "Scegli la regola violata"),
      ...list.map((r) => h("option", { value: r.code }, `${r.code} — ${r.text}`)));
  });
  const title = input("report-title", { placeholder: "Titolo breve del bug", maxlength: 120 });
  const steps = h("textarea", { id: "report-steps", name: "report-steps", testid: "report-steps", class: "input", rows: 4, placeholder: "1. Vai su...\n2. Clicca..." });
  const expected = h("textarea", { id: "report-expected", name: "report-expected", testid: "report-expected", class: "input", rows: 2 });
  const actual = h("textarea", { id: "report-actual", name: "report-actual", testid: "report-actual", class: "input", rows: 2 });
  const code = h("input", { id: "report-code", name: "report-code", testid: "report-code", class: "input", maxlength: 40, placeholder: "solo se un bug ti ha dato un codice" });
  // Coming from a bug that gave a code ("Segnalalo ora"): section, rule and code are filled in.
  let prefill = null;
  try { prefill = JSON.parse(sessionStorage.getItem("gceb.prefill") || "null"); sessionStorage.removeItem("gceb.prefill"); } catch { /* nothing to fill */ }
  if (prefill) {
    section.value = prefill.section || "";
    section.dispatchEvent(new Event("change"));
    rule.value = prefill.rule || "";
    code.value = prefill.code || "";
  }
  const testName = input("report-test-name", { placeholder: "es. tests/ui/battle.spec.js › HP mai negativi" });
  const link = input("report-link", { type: "url", placeholder: "https://github.com/.../actions/runs/..." });
  const asSquad = select("report-squad", Object.entries(SQUAD_LABEL));
  const shot = screenshotField();
  const result = h("div", { id: "report-result", testid: "report-result", "aria-live": "polite" });
  const list = h("tbody", { id: "report-list", testid: "report-list" });
  const squadFilter = select("report-filter-squad", [["", "Tutte le squadre"], ...["robot", "playwright", "performance"].map((k) => [k, SQUAD_LABEL[k]])]);
  const sectionFilter = select("report-filter-section", [["", "Tutte le sezioni"], ...rules.sections.map((s) => [s.id, s.name]), ["BONUS", "🎁 Bug bonus"]]);
  const statusFilter = select("report-filter-status", [["", "Tutti gli esiti"]]);
  const searchFilter = input("report-filter-search", { type: "search", placeholder: "Cerca: titolo, regola, sezione…" });
  const count = h("p", { class: "muted small", id: "report-filter-count", testid: "report-filter-count" });

  let allRows = [];
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const matches = (r) => {
    const words = norm(searchFilter.value).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const text = norm(r.hidden
      ? [r.section, r.section_name, SQUAD_LABEL[r.squad], STATUS[r.status]].join(" ")
      : [r.title, r.test_name, `${r.section}:${r.rule}`, r.section_name, SQUAD_LABEL[r.squad], STATUS[r.status]].join(" "));
    return words.every((w) => text.includes(w));
  };
  const drawRows = () => {
    const rows = allRows.filter((r) => (!squadFilter.value || r.squad === squadFilter.value)
      && (!sectionFilter.value || r.section === sectionFilter.value)
      && (!statusFilter.value || r.status === statusFilter.value)
      && matches(r));
    count.textContent = allRows.length ? `${rows.length} di ${allRows.length}` : "";
    if (!rows.length) {
      list.replaceChildren(h("tr", {}, h("td", { colspan: 8, class: "muted" },
        allRows.length ? "Nessuna segnalazione corrisponde ai filtri." : "Nessuna segnalazione, per ora.")));
      return;
    }
    list.replaceChildren(...rows.map((r) => h("tr", { testid: `report-${r.id}`, "data-status": r.status },
      h("td", {}, fmtDate(r.date)), h("td", {}, `Fase ${r.phase}`), h("td", {}, r.section_name), h("td", {}, r.hidden ? h("span", { class: "muted", title: "Nascosto: è di un'altra squadra" }, "🔒") : h("code", {}, r.rule)),
      h("td", {}, r.hidden ? h("span", { class: "muted" }, "🔒 nascosto") : [r.phase === 2 ? (r.test_name || r.title) : r.title, " ", screenshotButton(r)]), h("td", {}, SQUAD_LABEL[r.squad] || r.squad), h("td", {}, STATUS[r.status] || r.status), h("td", {}, r.points > 0 ? `+${r.points}` : r.points))));
  };
  [squadFilter, sectionFilter, statusFilter].forEach((el) => el.addEventListener("change", drawRows));
  searchFilter.addEventListener("input", drawRows);

  const refresh = async () => {
    allRows = await api("/reports");
    const cur = statusFilter.value;
    statusFilter.replaceChildren(h("option", { value: "" }, "Tutti gli esiti"),
      ...[...new Set(allRows.map((r) => r.status))].map((s) => h("option", { value: s }, STATUS[s] || s)));
    if ([...statusFilter.options].some((o) => o.value === cur)) statusFilter.value = cur;
    drawRows();
  };

  const form = h("form", { class: "card form form-wide", id: "report-form", testid: "report-form", novalidate: true },
    isAdmin ? [h("p", { class: "card notice", id: "admin-test-notice" }, "🛠️ Sei l'admin: puoi provare le segnalazioni a nome di una squadra. Punti ed esiti sono veri: quando hai finito le prove, vai su Admin → \"Azzera la gara\"."),
      field("Segnala a nome della squadra", asSquad)] : null,
    field("Sezione", section), field("Regola violata", rule), field("Titolo", title),
    field("Passi per riprodurlo", steps), field("Risultato atteso", expected), field("Risultato ottenuto", actual), field("Codice (facoltativo)", code), field("Screenshot", shot.el),
    phase === 2 ? [field("Nome del test automatico", testName), field("Link alla pipeline o al report", link)] : null,
    h("button", { type: "submit", class: "btn btn-primary", id: "report-submit", testid: "report-submit", disabled: ![1, 2].includes(phase) },
      phase === 2 ? "Invia la prova" : "Segnala il bug"),
    result);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submit = form.querySelector("#report-submit");
    submit.disabled = true;
    try {
      const res = await api("/reports", { method: "POST", body: {
        section: section.value, rule: rule.value, title: title.value, steps: steps.value, expected: expected.value, actual: actual.value, code: code.value.trim() || null,
        test_name: phase === 2 ? testName.value : null, link: phase === 2 ? link.value : null, squad: isAdmin ? asSquad.value : null, screenshot: shot.value() } });
      shot.clear();
      result.replaceChildren(h("p", { class: `message status-${res.status.toLowerCase()}`, testid: "report-message", "data-status": res.status }, res.message));
      toast(res.message, res.points > 0 || res.status === "PENDING" ? "ok" : "error");
      await refresh();
    } catch (err) {
      result.replaceChildren(h("p", { class: "error", role: "alert", testid: "report-error" }, err.message));
    } finally { submit.disabled = false; }
  });

  await refresh();
  const automation = contest.phase === 2 ? await automationSection(rules, isAdmin) : null;
  return page("report", contest.phase === 2 ? "Automazione" : "Segnala un bug",
    h("div", { class: "card phase-banner", testid: "phase-banner", "data-phase": contest.phase }, `🏁 ${contest.phase_label}`),
    phase === 1 ? h("p", { class: "muted" }, "Fase 1: la prima squadra che segnala correttamente un bug funzionale o visivo prende 5 punti, le altre squadre che lo trovano dopo 3. Attenzione: una segnalazione sbagliata costa 2 punti.") : null,
    automation,
    ![1, 2].includes(phase) ? h("p", { class: "card notice", id: "report-closed", testid: "report-closed" },
      phase === 0 ? "⏳ La gara non è ancora iniziata: il pulsante si attiva quando l'organizzatore apre la Fase 1." : "🏁 La gara è conclusa: le segnalazioni sono chiuse.") : null,
    contest.phase === 2 ? null : form,
    h("h2", {}, "Tutte le segnalazioni"), isAdmin ? null : h("p", { class: "muted small" }, "Vedete le segnalazioni di tutte le squadre: delle altre solo sezione, squadra ed esito, cosa hanno trovato resta nascosto 🔒."),
    h("div", { class: "grid report-filters", id: "report-filters", testid: "report-filters" },
      field("Squadra", squadFilter), field("Sezione", sectionFilter), field("Esito", statusFilter), field("Cerca", searchFilter)),
    count,
    h("table", { class: "card table", id: "report-table", testid: "report-table" },
      h("thead", {}, h("tr", {}, ["Data", "Fase", "Sezione", "Regola", "Titolo", "Squadra", "Esito", "Punti"].map((t) => h("th", { scope: "col" }, t)))), list));
}
