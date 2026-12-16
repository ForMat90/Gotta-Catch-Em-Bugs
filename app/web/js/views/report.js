import { screenshotButton, screenshotField } from "./shot.js";
import { api, session } from "../api.js";
import { field, fmtTime, h, input, page, select, toast, SQUAD_LABEL } from "../ui.js";

const STATUS = {
  CONFIRMED: "✅ Confermato", DUPLICATE: "♻️ Già trovato", WRONG: "❌ Non valido", LOAD: "⚡ Bug di carico (Fase 2)",
  REVOKED: "🚫 Annullato dal TL", PENDING: "⏳ In verifica", APPROVED: "✅ Approvato", REJECTED: "❌ Respinto", OTHER_CATEGORY: "↪️ Altra categoria",
};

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
  const testName = input("report-test-name", { placeholder: "es. tests/ui/battle.spec.js › HP mai negativi" });
  const link = input("report-link", { type: "url", placeholder: "https://github.com/.../actions/runs/..." });
  const asSquad = select("report-squad", Object.entries(SQUAD_LABEL));
  const shot = screenshotField();
  const result = h("div", { id: "report-result", testid: "report-result", "aria-live": "polite" });
  const list = h("tbody", { id: "report-list", testid: "report-list" });

  const refresh = async () => {
    const rows = await api("/reports");
    list.replaceChildren(...rows.map((r) => h("tr", { testid: `report-${r.id}`, "data-status": r.status },
      h("td", {}, fmtTime(r.created_at)), h("td", {}, `Fase ${r.phase}`), h("td", {}, r.section_name), h("td", {}, h("code", {}, r.rule)),
      h("td", {}, r.title, " ", screenshotButton(r)), h("td", {}, r.trainer_name), h("td", {}, STATUS[r.status] || r.status), h("td", {}, r.points > 0 ? `+${r.points}` : r.points))));
  };

  const form = h("form", { class: "card form form-wide", id: "report-form", testid: "report-form", novalidate: true },
    isAdmin ? [h("p", { class: "card notice", id: "admin-test-notice" }, "🛠️ Sei l'admin: puoi provare le segnalazioni a nome di una squadra. Punti ed esiti sono veri: quando hai finito le prove, vai su Admin → \"Azzera la gara\"."),
      field("Segnala a nome della squadra", asSquad)] : null,
    field("Sezione", section), field("Regola violata", rule), field("Titolo", title),
    field("Passi per riprodurlo", steps), field("Risultato atteso", expected), field("Risultato ottenuto", actual), field("Screenshot", shot.el),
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
        section: section.value, rule: rule.value, title: title.value, steps: steps.value, expected: expected.value, actual: actual.value,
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
  return page("report", "Segnala un bug",
    h("div", { class: "card phase-banner", testid: "phase-banner", "data-phase": contest.phase }, `🏁 ${contest.phase_label}`),
    phase === 1 ? h("p", { class: "muted" }, "Fase 1: la prima squadra che segnala correttamente un bug funzionale o visivo prende 5 punti, le altre squadre che lo trovano dopo 3. Attenzione: una segnalazione sbagliata costa 2 punti.") : null,
    phase === 2 ? h("p", { class: "muted" }, "Fase 2: invia la prova automatica di un bug (nome del test e link). Il TL la verifica.") : null,
    ![1, 2].includes(phase) ? h("p", { class: "card notice", id: "report-closed", testid: "report-closed" },
      phase === 0 ? "⏳ La gara non è ancora iniziata: il pulsante si attiva quando l'organizzatore apre la Fase 1." : "🏁 La gara è conclusa: le segnalazioni sono chiuse.") : null,
    form,
    h("h2", {}, isAdmin ? "Tutte le segnalazioni" : "Le segnalazioni della tua squadra"),
    h("table", { class: "card table", id: "report-table", testid: "report-table" },
      h("thead", {}, h("tr", {}, ["Quando", "Fase", "Sezione", "Regola", "Titolo", "Chi", "Esito", "Punti"].map((t) => h("th", { scope: "col" }, t)))), list));
}
