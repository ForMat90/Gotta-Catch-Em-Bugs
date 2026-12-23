import { screenshotButton } from "./shot.js";
import { api, session } from "../api.js";
import { fmtTime, h, page, toast, SQUAD_LABEL } from "../ui.js";

const STATUS_LABEL = { CONFIRMED: "confermato", DUPLICATE: "già segnalato", WRONG: "sbagliato", REVOKED: "annullato", LOAD: "di carico", NO_CODE: "senza codice",
  PENDING: "in attesa", APPROVED: "approvato", REJECTED: "respinto", OTHER_CATEGORY: "altra categoria", OTHER_SQUAD: "di un'altra squadra" };

// Phase 2: every test name each squad sent, by squad, with who sent it (only the admin sees that).
// Every section can be folded; open/closed and the filters survive the redraw that follows each action.
const ui = (() => { try { return JSON.parse(localStorage.getItem("gceb.admin.ui") || "{}"); } catch { return {}; } })();
const keep = () => { try { localStorage.setItem("gceb.admin.ui", JSON.stringify(ui)); } catch { /* not kept */ } };
function fold(id, title, open, ...children) {
  const isOpen = ui[`open:${id}`] ?? open;
  const box = h("details", { class: "card fold", id, testid: id, open: isOpen }, h("summary", {}, h("h2", {}, title)), ...children);
  box.addEventListener("toggle", () => { ui[`open:${id}`] = box.open; keep(); });
  return box;
}
function remembered(el, key) {
  if (ui[key] !== undefined) el.value = ui[key];
  el.addEventListener(el.tagName === "INPUT" ? "input" : "change", () => { ui[key] = el.value; keep(); });
  return el;
}

function automationReview(all, decide) {
  const p2 = all.filter((r) => r.phase === 2);
  const pending = p2.filter((r) => r.status === "PENDING").length;
  const squads = ["robot", "playwright", "performance"];
  return fold("admin-automation", `Automazione · Fase 2 (${pending} da verificare)`, pending > 0,
    h("p", { class: "muted small" }, "Per ogni squadra, i test indicati per ogni bug. Apri la repo della squadra, controlla che il test esista, giri nella pipeline e fallisca proprio per quel bug, poi Approva (i punti arrivano da soli) o Respingi (la squadra può correggere e rimandare)."),
    squads.map((k) => {
      const mine = p2.filter((r) => r.squad === k);
      return h("div", { class: "admin-squad-block", testid: "admin-automation-squad", "data-squad": k },
        h("h3", {}, `${SQUAD_LABEL[k]} · ${mine.filter((r) => r.status === "APPROVED").length} approvati, ${mine.filter((r) => r.status === "PENDING").length} da verificare`),
        mine.length ? h("div", { class: "table-scroll" }, h("table", { class: "table" },
          h("thead", {}, h("tr", {}, ["Quando", "Bug", "Test automatico", "Chi l'ha inserito", "Esito", "Punti", ""].map((t) => h("th", {}, t)))),
          h("tbody", {}, mine.map((r) => h("tr", { testid: "admin-automation-row", "data-status": r.status },
            h("td", {}, fmtTime(r.created_at)), h("td", {}, h("code", {}, `${r.section}:${r.rule}`)), h("td", {}, h("code", {}, r.test_name || r.title)),
            h("td", {}, r.trainer_name || "—"), h("td", {}, STATUS_LABEL[r.status] || r.status),
            h("td", {}, r.status === "PENDING" ? `(+${r.value})` : `${(r.points || 0) > 0 ? "+" : ""}${r.points || 0}`),
            h("td", { class: "nowrap" }, r.status === "PENDING" ? [
              h("button", { type: "button", class: "btn btn-primary", testid: "admin-approve", onclick: decide(r.id, "approve") }, "Approva"), " ",
              h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", testid: "admin-reject", onclick: decide(r.id, "reject") }, "Respingi")] : ""))))))
          : h("p", { class: "muted small" }, "Ancora nessun test."));
    }));
}

// Every report of every squad, doubles included: who reported what, and how each squad works.
// Delete a report sent by mistake (two clicks): it disappears, and so do its points, whether +5, 0 or -2.
function removeButton(r, remove) {
  const sure = h("span", { hidden: true }, " Sicuro? ",
    h("button", { type: "button", class: "btn btn-danger", testid: "admin-report-delete-yes", onclick: remove(r.id) }, "Sì"));
  return h("span", {}, h("button", { type: "button", class: "btn btn-ghost", testid: "admin-report-delete", title: "Inviata per errore: la cancella, con i suoi punti", onclick: () => { sure.hidden = false; } }, "Elimina"), sure);
}

// Who sent a report: name and email (admin only). A non-company account gets a red tag and can be given
// to a player of the same squad, so the report counts for the real person.
function whoCell(r, players, assign) {
  if (!r.trainer_email) return r.trainer_name || "—";
  const cell = [h("div", {}, r.trainer_name || "—"), h("div", { class: "who-email", testid: "admin-report-email" }, r.trainer_email)];
  if (!r.outsider) return cell;
  const mates = players.filter((p) => p.squad === r.squad);
  const pick = h("select", { class: "input", testid: "admin-assign-select" }, h("option", { value: "" }, "Dai a…"), mates.map((p) => h("option", { value: p.id }, p.email)));
  const go = h("button", { type: "button", class: "btn btn-ghost", testid: "admin-assign" }, "Attribuisci");
  go.addEventListener("click", () => pick.value && assign(r.id, pick.value)());
  return [...cell, h("span", { class: "tag-outsider", testid: "admin-outsider" }, "mail non aziendale"), mates.length ? h("div", { class: "assign" }, pick, go) : null];
}

// A real bug that is not in the catalog (or one deleted by mistake): the TL confirms it by hand with the points he decides.
function manualBug(sections, call, players) {
  const squad = h("select", { class: "input", id: "manual-squad", testid: "manual-squad" }, Object.entries(SQUAD_LABEL).filter(([k]) => k !== "loadtest").map(([k, v]) => h("option", { value: k }, v)));
  const section = h("select", { class: "input", id: "manual-section", testid: "manual-section" }, sections.map((s) => h("option", { value: s.id }, s.name)));
  const title = h("input", { class: "input", id: "manual-title", testid: "manual-title", maxlength: 120, placeholder: "es. sessione vecchia aprendo due schede" });
  const points = h("input", { class: "input", id: "manual-points", testid: "manual-points", type: "number", value: 5, min: -50, max: 50 });
  const who = h("select", { class: "input", id: "manual-who", testid: "manual-who" });
  const fillWho = () => who.replaceChildren(h("option", { value: "" }, "— nessuno (TL) —"), ...players.filter((p) => p.squad === squad.value).map((p) => h("option", { value: p.id }, `${p.name} · ${p.email}`)));
  squad.addEventListener("change", fillWho); fillWho();
  const send = h("button", { type: "button", class: "btn btn-primary", id: "manual-send", testid: "manual-send" }, "Conferma e assegna i punti");
  send.addEventListener("click", () => call("/admin/reports/manual", { squad: squad.value, section: section.value, title: title.value, points: Number(points.value), trainer_id: who.value || null }, "Bug confermato a mano.")());
  return fold("admin-manual", "Bug fuori catalogo", false, h("div", { class: "form form-wide" },
    h("p", { class: "muted small" }, "Per un bug vero che non è tra quelli piantati, o per rimettere una segnalazione eliminata per errore: scegli squadra e sezione, scrivi il bug e i punti. Compare tra le segnalazioni come confermato dal TL e si può annullare o eliminare come le altre."),
    h("div", { class: "grid grid-3" }, h("label", { class: "field" }, "Squadra", squad), h("label", { class: "field" }, "Sezione", section), h("label", { class: "field" }, "Punti", points)),
    h("label", { class: "field" }, "Chi l'ha trovato", who), h("label", { class: "field" }, "Il bug", title), send));
}

// Copies of the game data: one automatic copy a day at 13:00 (only the latest is kept) and up to 5 manual ones.
function backups(list, call, draw) {
  const auth = () => ({ Authorization: `Bearer ${session.token}` });
  const download = (b) => async () => {
    const res = await fetch(`/api/admin/backups/${b.id}/download`, { headers: auth() });
    if (!res.ok) { toast("Download non riuscito.", "error"); return; }
    const a = h("a", { href: URL.createObjectURL(await res.blob()), download: (res.headers.get("Content-Disposition") || "").split('"')[1] || "backup.json" });
    document.body.append(a); a.click(); a.remove();
  };
  const restore = (b) => {
    const sure = h("span", { hidden: true }, " Sicuro? Torna tutto com'era a quell'ora e si perde quello che è successo dopo (se vuoi poter tornare indietro, prima fai una copia manuale) ",
      h("button", { type: "button", class: "btn btn-danger", testid: "backup-restore-yes", onclick: call(`/admin/backups/${b.id}/restore`, undefined, "Backup ripristinato.") }, "Sì"));
    return h("span", {}, h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", testid: "backup-restore", onclick: () => { sure.hidden = false; } }, "Ripristina"), sure);
  };
  const file = h("input", { type: "file", accept: ".json,application/json", id: "backup-file", testid: "backup-file", class: "input" });
  const upload = h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", testid: "backup-upload" }, "Ripristina dal file");
  upload.addEventListener("click", async () => {
    if (!file.files[0]) { toast("Scegli prima un file di backup.", "error"); return; }
    const res = await fetch("/api/admin/backups/upload", { method: "POST", headers: { ...auth(), "Content-Type": "application/json" }, body: await file.files[0].text() });
    const data = await res.json().catch(() => ({}));
    toast(res.ok ? "Backup ripristinato dal file." : data.detail || "Ripristino non riuscito.", res.ok ? "ok" : "error");
    if (res.ok) draw();
  });
  const sum = (c) => `${c.trainers || 0} allenatori · ${c.bugmons || 0} Bugmon · ${c.reports || 0} segnalazioni`;
  return fold("admin-backups", "Copie di backup", false,
    h("p", { class: "muted small" }, "Automatica: una al giorno alle 13, sostituisce quella del giorno prima (ne resta sempre una sola). Manuali: quelle che fai tu, al massimo 5: la sesta prende il posto della più vecchia. Le due non si toccano mai."),
    h("p", { class: "muted small" }, "Le copie sono leggere: giocatori e password, Bugmon (squadra e Centro), segnalazioni, punti e bug trovati, fase della gara, punti del TL e bonus, sfide e vincitori del leggendario. Gli screenshot si salvano una volta sola in un archivio (se ci sono già non si risalvano) e il ripristino li rimette. Restano fuori incontri e battaglie, che sono usa e getta. Ripristina rimette tutto com'era al momento della copia: quello che è successo dopo si perde."),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn btn-primary", id: "backup-now", testid: "backup-now", onclick: call("/admin/backups", undefined, "Copia fatta.") }, "Fai una copia adesso")),
    [["automatico", "Automatica (ogni giorno alle 13)", 1], ["manuale", "Manuali", 5]].map(([kind, label, max]) => {
      const mine = list.filter((b) => b.kind === kind);
      return [h("h3", {}, `${label} · ${mine.length}/${max}`), mine.length ? h("table", { class: "table", testid: `backup-list-${kind}` },
        h("thead", {}, h("tr", {}, ["Quando", "Perché", "Cosa c'è", ""].map((t) => h("th", {}, t)))),
        h("tbody", {}, mine.map((b) => h("tr", { testid: "backup-row" }, h("td", {}, fmtTime(b.at)), h("td", {}, b.reason), h("td", {}, sum(b.counts)),
          h("td", {}, h("button", { type: "button", class: "btn btn-ghost", testid: "backup-download", onclick: download(b) }, "Scarica"), " ", restore(b))))))
        : h("p", { class: "muted small" }, "Nessuna copia.")];
    }).flat(),
    h("div", { class: "actions" }, file, upload));
}

// A wrong report that only picked the wrong section or rule: move it to the right one, it gets the normal points.
function fixRule(r, rules, fix) {
  const section = h("select", { class: "input", testid: "fix-section" }, rules.sections.map((s) => h("option", { value: s.id, selected: s.id === r.section }, s.name)));
  const rule = h("select", { class: "input", testid: "fix-rule" });
  const fill = () => rule.replaceChildren(...[...rules.general, ...(rules.by_section[section.value] || [])].map((x) => h("option", { value: x.code }, `${x.code} — ${x.text}`)));
  section.addEventListener("change", fill); fill();
  const go = h("button", { type: "button", class: "btn btn-primary", testid: "fix-send" }, "Sposta");
  go.addEventListener("click", () => fix(r.id, section.value, rule.value)());
  const box = h("div", { class: "fix-box", hidden: true }, section, rule, go);
  const open = h("button", { type: "button", class: "btn btn-ghost", testid: "admin-report-fix", title: "Sezione o regola sbagliate ma il bug c'è: spostala su quelle giuste e prende i punti normali" }, "Correggi regola");
  open.addEventListener("click", () => { box.hidden = !box.hidden; });
  return h("div", {}, open, box);
}

function allReports(all, decide, remove, players, assign, rules, fix) {
  const squads = ["robot", "playwright", "performance"]; // the three contest squads
  const sum = (k) => {
    const mine = all.filter((r) => r.squad === k), p1 = mine.filter((r) => r.phase === 1);
    return { total: mine.length, first: p1.filter((r) => r.status === "CONFIRMED" && !r.late).length, late: p1.filter((r) => r.status === "CONFIRMED" && r.late).length,
      dup: mine.filter((r) => r.status === "DUPLICATE").length, wrong: mine.filter((r) => r.status === "WRONG" || r.status === "REVOKED").length };
  };
  const filter = remembered(h("select", { class: "input", id: "admin-reports-squad", testid: "admin-reports-squad" },
    h("option", { value: "" }, "Tutte le squadre"), squads.map((k) => h("option", { value: k }, SQUAD_LABEL[k]))), "reports:squad");
  const search = remembered(h("input", { class: "input", id: "admin-reports-search", testid: "admin-reports-search", type: "search",
    placeholder: "Cerca: titolo, descrizione, regola, nome, email…" }), "reports:search");
  const statusFilter = remembered(h("select", { class: "input", id: "admin-reports-status", testid: "admin-reports-status" },
    h("option", { value: "" }, "Tutti gli esiti"), [...new Set(all.map((r) => r.status))].map((s) => h("option", { value: s }, STATUS_LABEL[s] || s))), "reports:status");
  const phaseFilter = remembered(h("select", { class: "input", id: "admin-reports-phase", testid: "admin-reports-phase" },
    h("option", { value: "" }, "Tutte le fasi"), h("option", { value: "1" }, "Fase 1"), h("option", { value: "2" }, "Fase 2")), "reports:phase");
  const sectionFilter = remembered(h("select", { class: "input", id: "admin-reports-section", testid: "admin-reports-section" },
    h("option", { value: "" }, "Tutte le sezioni"), rules.sections.map((x) => h("option", { value: x.id }, x.name))), "reports:section");
  const count = h("span", { class: "muted small", testid: "admin-reports-count" });
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const matches = (r) => {
    const words = norm(search.value).split(/\s+/).filter(Boolean);
    const text = norm([r.title, r.steps, r.expected, r.actual, r.test_name, `${r.section}:${r.rule}`, r.section_name, r.trainer_name, r.trainer_email, SQUAD_LABEL[r.squad], STATUS_LABEL[r.status]].join(" "));
    return words.every((w) => text.includes(w));
  };
  // Everyone who reported the same section and rule in Phase 1, in the order they sent it: who was first, who came after, who got 0.
  const same = {};
  all.filter((r) => r.phase === 1 && r.rule !== "TL").sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    .forEach((r) => { (same[`${r.section}:${r.rule}`] ||= []).push(r); });
  const shotIcon = (x) => { const b = screenshotButton(x); if (b) { b.textContent = "📷"; b.title = `Screenshot di ${x.trainer_name || "—"}`; } return b; };
  const sameCell = (r) => {
    if (r.phase !== 1 || r.rule === "TL") return "—";
    const list = same[`${r.section}:${r.rule}`] || [];
    const missing = squads.filter((k) => !list.some((x) => x.squad === k));
    return [...list.map((x, i) => h("div", { class: `small same-bug${x.id === r.id ? " me" : ""}` },
      `${i + 1}° ${SQUAD_LABEL[x.squad] || x.squad} · ${x.trainer_name || "—"} `,
      h("span", { class: "muted" }, `${(x.points || 0) > 0 ? "+" : ""}${x.points || 0} `), shotIcon(x))),
      h("div", { class: "small same-missing" }, missing.length ? `Non ancora: ${missing.map((k) => SQUAD_LABEL[k]).join(", ")}` : "Segnalato da tutte le squadre")];
  };
  const body = h("tbody", {});
  const fill = () => { const rows = all.filter((r) => (!filter.value || r.squad === filter.value) && (!statusFilter.value || r.status === statusFilter.value)
      && (!phaseFilter.value || String(r.phase) === phaseFilter.value) && (!sectionFilter.value || r.section === sectionFilter.value) && matches(r));
    count.textContent = `${rows.length} di ${all.length}`;
    body.replaceChildren(...rows.map((r) => h("tr", { testid: "admin-report-row", "data-status": r.status },
    h("td", {}, fmtTime(r.created_at)), h("td", {}, `F${r.phase}`), h("td", {}, SQUAD_LABEL[r.squad] || r.squad), h("td", {}, whoCell(r, players, assign)),
    h("td", {}, h("code", {}, `${r.section}:${r.rule}`)), h("td", {}, h("strong", {}, r.title || "—"), " ", screenshotButton(r),
      [r.steps, r.expected && `Atteso: ${r.expected}`, r.actual && `Ottenuto: ${r.actual}`, r.test_name && `Test: ${r.test_name}`].some(Boolean)
        ? h("div", { class: "muted small pre report-desc" }, [r.steps, r.expected && `Atteso: ${r.expected}`, r.actual && `Ottenuto: ${r.actual}`, r.test_name && `Test: ${r.test_name}`].filter(Boolean).join("\n")) : null),
    h("td", {}, r.manual ? "confermato dal TL" : STATUS_LABEL[r.status] || r.status, r.late ? " (dopo un'altra squadra)" : ""),
    h("td", {}, r.status === "PENDING" ? `(+${r.value})` : `${(r.points || 0) > 0 ? "+" : ""}${r.points || 0}`),
    h("td", { testid: "admin-report-same" }, sameCell(r)),
    h("td", {}, r.status === "CONFIRMED" ? h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", testid: "admin-report-revoke", onclick: decide(r.id, "revoke") }, "Annulla") : "",
      ["WRONG", "CONFIRMED", "DUPLICATE"].includes(r.status) && r.phase === 1 && r.rule !== "TL" ? fixRule(r, rules, fix) : "",
      r.status === "WRONG" ? h("button", { type: "button", class: "btn btn-ghost", testid: "admin-report-validate", title: "Il bug c'è davvero: diventa confermato dal TL, +5 al posto di −2", onclick: decide(r.id, "validate") }, "Convalida") : "",
      " ", removeButton(r, remove))))); };
  [filter, statusFilter, phaseFilter, sectionFilter].forEach((x) => x.addEventListener("change", fill)); search.addEventListener("input", fill); fill();
  return fold("admin-all-reports", `Segnalazioni (${all.length})`, true,
    h("p", { class: "muted small" }, "Ogni segnalazione di ogni squadra, anche quelle che non hanno preso punti. Se una segnalazione confermata non descrive davvero il bug, premi Annulla: la squadra prende −2 al posto dei punti. Se il bug c'è ma hanno scelto sezione o regola sbagliate, premi Correggi regola e scegli quelle giuste: prende i punti normali (+5 se primi, +3 se dopo un'altra squadra, 0 se l'avevano già segnalato). Se una segnalazione data per sbagliata è giusta ma il bug non è tra quelli piantati, premi Convalida: diventa confermata dal TL, +5 al posto di −2. Se è stata inviata per errore (una prova, un doppio invio), premi Elimina: sparisce con i suoi punti, come se non fosse mai stata inviata."),
    h("table", { class: "table", id: "admin-squad-summary", testid: "admin-squad-summary" },
      h("thead", {}, h("tr", {}, ["Squadra", "Segnalazioni", "Primi (+5)", "Dopo altri (+3)", "Già segnalati (0)", "Sbagliati o annullati (−2)"].map((t) => h("th", {}, t)))),
      h("tbody", {}, squads.map((k) => { const s = sum(k); return h("tr", {}, h("td", {}, h("strong", {}, SQUAD_LABEL[k])), h("td", {}, s.total), h("td", {}, s.first), h("td", {}, s.late), h("td", {}, s.dup), h("td", {}, s.wrong)); }))),
    h("div", { class: "grid grid-3 report-filters" }, h("label", { class: "field" }, "Squadra", filter), h("label", { class: "field" }, "Esito", statusFilter),
      h("label", { class: "field" }, "Fase", phaseFilter), h("label", { class: "field" }, "Sezione", sectionFilter), h("label", { class: "field" }, "Cerca", search)), count,
    h("div", { class: "table-scroll" }, h("table", { class: "table" },
      h("thead", {}, h("tr", {}, ["Quando", "Fase", "Squadra", "Chi", "Regola", "Titolo", "Esito", "Punti", "Stesso bug", ""].map((t) => h("th", {}, t)))), body)));
}

function catalog(bugs, kindLabel) {
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const search = remembered(h("input", { class: "input", id: "catalog-search", testid: "catalog-search", type: "search", placeholder: "Cerca: descrizione, regola, titolo…" }), "catalog:search");
  const state = remembered(h("select", { class: "input", id: "catalog-state", testid: "catalog-state" },
    h("option", { value: "" }, "Trovati e no"), h("option", { value: "found" }, "Solo trovati"), h("option", { value: "free" }, "Solo da trovare"),
    ["robot", "playwright", "performance"].map((k) => h("option", { value: `missing:${k}` }, `Mancano a ${SQUAD_LABEL[k]}`))), "catalog:state");
  const kind = remembered(h("select", { class: "input", id: "catalog-kind", testid: "catalog-kind" },
    h("option", { value: "" }, "Tutti i tipi"), Object.entries(kindLabel).map(([k, v]) => h("option", { value: k }, v))), "catalog:kind");
  const squad = remembered(h("select", { class: "input", id: "catalog-squad", testid: "catalog-squad" },
    h("option", { value: "" }, "Trovato da chiunque"), ["robot", "playwright", "performance"].map((k) => h("option", { value: k }, SQUAD_LABEL[k]))), "catalog:squad");
  const count = h("span", { class: "muted small", testid: "catalog-count" });
  const body = h("tbody", {});
  const fill = () => {
    const words = norm(search.value).split(/\s+/).filter(Boolean);
    const isSquad = (a, k) => a.squad === k || a.squad_name === SQUAD_LABEL[k];
    const has = (b, k) => (b.found_by && b.found_by.squad === k) || (b.also_by || []).some((a) => isSquad(a, k) && a.status === "CONFIRMED");
    const stateOk = (b) => !state.value || (state.value.startsWith("missing:") ? b.kind === "f" && !has(b, state.value.slice(8)) : (state.value === "found") === !!b.found_by);
    const rows = bugs.filter((b) => stateOk(b) && (!kind.value || b.kind === kind.value)
      && (!squad.value || (b.found_by && b.found_by.squad === squad.value) || (b.also_by || []).some((a) => isSquad(a, squad.value)))
      && words.every((w) => norm([b.description, `${b.section} ${b.rule}`, b.found_by && b.found_by.title, b.found_by && b.found_by.squad_name].join(" ")).includes(w)));
    count.textContent = `${rows.length} di ${bugs.length}`;
    body.replaceChildren(...rows.map((b) => h("tr", { testid: "catalog-row", "data-found": String(!!b.found_by), class: b.found_by ? "found" : "" },
      h("td", {}, b.number), h("td", {}, h("code", {}, `${b.section} · ${b.rule}`)), h("td", {}, kindLabel[b.kind]),
      h("td", {}, b.description),
      h("td", {}, b.found_by ? [h("strong", {}, b.found_by.squad_name), h("div", { class: "muted small" }, `"${b.found_by.title}"`)] : "—"),
      h("td", {}, (b.also_by || []).length ? (b.also_by).map((a) => h("div", { class: "small" }, `${a.squad_name} · ${a.trainer_name || ""} `,
        h("span", { class: "muted" }, `${fmtTime(a.at)} · ${STATUS_LABEL[a.status] || a.status} (${a.points > 0 ? "+" : ""}${a.points})`))) : "—"),
      h("td", {}, b.approved_for.join(", ") || "—"))));
  };
  [state, kind, squad].forEach((x) => x.addEventListener("change", fill)); search.addEventListener("input", fill); fill();
  return fold("admin-catalog", `Catalogo dei bug (${bugs.filter((b) => b.found_by).length} trovati in Fase 1)`, false,
    h("p", { class: "muted small" }, "Solo per te: la descrizione ufficiale di ogni bug accanto alla segnalazione della squadra che l'ha preso, per controllare che corrispondano."),
    h("div", { class: "grid grid-3 report-filters" }, h("label", { class: "field" }, "Stato", state), h("label", { class: "field" }, "Tipo", kind),
      h("label", { class: "field" }, "Squadra", squad), h("label", { class: "field" }, "Cerca", search)), count,
    h("div", { class: "table-scroll" }, h("table", { class: "table", id: "admin-bug-catalog", testid: "admin-bug-catalog" },
      h("thead", {}, h("tr", {}, ["#", "Sezione · Regola", "Tipo", "Il bug", "Trovato da (Fase 1)", "Segnalato anche da", "Prove approvate (Fase 2)"].map((t) => h("th", {}, t)))), body)));
}

// Who played: one row per player of the three squads, also those who never reported anything.
function playersReport(players, all) {
  const squad = remembered(h("select", { class: "input", id: "players-squad", testid: "players-squad" },
    h("option", { value: "" }, "Tutte le squadre"), ["robot", "playwright", "performance"].map((k) => h("option", { value: k }, SQUAD_LABEL[k]))), "players:squad");
  const search = remembered(h("input", { class: "input", id: "players-search", testid: "players-search", type: "search", placeholder: "Cerca: nome o email…" }), "players:search");
  const norm = (t) => String(t || "").toLowerCase();
  const stats = players.map((p) => {
    const mine = all.filter((r) => r.trainer_id === p.id), p1 = mine.filter((r) => r.phase === 1);
    const found = p1.filter((r) => r.status === "CONFIRMED");
    const last = mine.reduce((a, r) => (!a || r.created_at > a ? r.created_at : a), null);
    return { ...p, sent: mine.length, found: found.length, first: found.filter((r) => !r.late).length, dup: mine.filter((r) => r.status === "DUPLICATE").length,
      wrong: mine.filter((r) => r.status === "WRONG" || r.status === "REVOKED").length, approved: mine.filter((r) => r.phase === 2 && r.status === "APPROVED").length,
      points: mine.reduce((a, r) => a + (r.points || 0), 0), last };
  }).sort((a, b) => b.found - a.found || b.points - a.points || String(a.name).localeCompare(String(b.name)));
  const count = h("span", { class: "muted small", testid: "players-count" });
  const body = h("tbody", {});
  const fill = () => {
    const words = norm(search.value).split(/\s+/).filter(Boolean);
    const rows = stats.filter((x) => (!squad.value || x.squad === squad.value) && words.every((w) => norm(`${x.name} ${x.email}`).includes(w)));
    const idle = rows.filter((x) => !x.sent).length;
    count.textContent = `${rows.length} giocatori · ${idle} senza nessuna segnalazione`;
    body.replaceChildren(...rows.map((x) => h("tr", { testid: "players-row", class: x.sent ? "" : "idle" },
      h("td", {}, h("strong", {}, x.name || "—"), h("div", { class: "who-email" }, x.email)), h("td", {}, SQUAD_LABEL[x.squad] || x.squad),
      h("td", {}, h("strong", {}, x.found)), h("td", {}, x.first), h("td", {}, x.sent), h("td", {}, x.dup), h("td", {}, x.wrong), h("td", {}, x.approved),
      h("td", {}, `${x.points > 0 ? "+" : ""}${x.points}`), h("td", {}, x.last ? fmtTime(x.last) : "nessuna segnalazione"))));
  };
  squad.addEventListener("change", fill); search.addEventListener("input", fill); fill();
  return fold("admin-players", "Giocatori", false,
    h("p", { class: "muted small" }, "Chi ha giocato e quanto: per ogni persona i bug trovati in Fase 1 (confermati, primi o dopo un'altra squadra), le segnalazioni inviate e come sono andate, le prove approvate in Fase 2 e i punti portati alla squadra. In tempo reale, come il resto della pagina."),
    h("div", { class: "grid grid-3 report-filters" }, h("label", { class: "field" }, "Squadra", squad), h("label", { class: "field" }, "Cerca", search)), count,
    h("div", { class: "table-scroll" }, h("table", { class: "table", id: "admin-players-table", testid: "admin-players-table" },
      h("thead", {}, h("tr", {}, ["Giocatore", "Squadra", "Bug trovati", "Di cui primi", "Segnalazioni", "Già segnalati", "Sbagliati o annullati", "Prove Fase 2", "Punti portati", "Ultima segnalazione"].map((t) => h("th", {}, t)))), body)));
}

export async function adminView() {
  const root = h("div", { id: "admin-root" });
  const draw = async () => {
    const [cfg, legendary] = await Promise.all([api("/admin/contest"), api("/legendary")]);
    const bugs = await api("/admin/bugs");
    const all = await api("/admin/reports");
    const [players, rules, backupList] = await Promise.all([api("/admin/players"), api("/rules"), api("/admin/backups")]);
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
      try { await api(`/admin/reports/${id}/${action}`, { method: "POST" }); toast({ approve: "Approvata.", reject: "Respinta.", revoke: "Annullata: -2 punti, il bug torna libero.", validate: "Convalidata: +5 punti al posto di −2." }[action]); draw(); }
      catch (err) { toast(err.message, "error"); }
    };
    const fix = (id, section, rule) => async () => {
      try { const r = await api(`/admin/reports/${id}/fix-rule`, { method: "POST", body: { section, rule } }); toast(r.message, r.points > 0 ? "ok" : "info"); draw(); }
      catch (err) { toast(err.message, "error"); }
    };
    const assign = (id, trainerId) => async () => {
      try { await api(`/admin/reports/${id}/assign`, { method: "POST", body: { trainer_id: trainerId } }); toast("Segnalazione attribuita.", "ok"); draw(); }
      catch (err) { toast(err.message, "error"); }
    };
    const remove = (id) => async () => {
      try { await api(`/admin/reports/${id}`, { method: "DELETE" }); toast("Segnalazione eliminata, con i suoi punti.", "ok"); draw(); }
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
    const go = (id) => () => { const el = document.getElementById(id); if (el) { if (el.tagName === "DETAILS") el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); } };
    const index = h("nav", { class: "admin-index", testid: "admin-index" }, [["admin-all-reports", "Segnalazioni"], ["admin-players", "Giocatori"], ["admin-catalog", "Catalogo"], ["admin-manual", "Fuori catalogo"],
      ["admin-automation", "Fase 2"], ["admin-contest", "Gara"], ["admin-legendary", "Heisenbug"], ["admin-backups", "Backup"], ["admin-reset", "Reset"]]
      .map(([id, label]) => h("button", { type: "button", class: "btn btn-ghost", onclick: go(id) }, label)));
    root.replaceChildren(index,
      allReports(all, decide, remove, players, assign, rules, fix),
      playersReport(players, all),
      catalog(bugs, kindLabel),
      manualBug(rules.sections, call, players),
      fold("admin-contest", "Gara", false, h("div", { class: "form form-wide" },
        h("label", { class: "field" }, "Fase", phase),
        h("div", { class: "grid grid-3" }, tlInputs), tlLeft,
        h("div", { class: "grid grid-3" }, bonusInputs),
        h("p", { class: "muted small" }, `Bonus della presentazione finale: da 0 a ${cfg.bonus_max} punti per squadra, in base a come va la presentazione (chiara, ben fatta, convincente).`),
        h("button", { type: "button", class: "btn btn-primary", id: "admin-save", onclick: save }, "Salva"))),
      automationReview(all, decide),
      fold("admin-legendary", "Caccia all'Heisenbug", false,
        h("p", {}, `Modalità: ${legendary.mode} · ${legendary.open ? "APERTO" : "chiuso"} · evento ${legendary.event_id} · vincitori: ${legendary.winners.join(", ") || "nessuno"}`),
        h("div", { class: "actions" },
          h("button", { type: "button", class: "btn btn-primary", onclick: call("/admin/legendary/mode", { mode: "open" }, "Evento aperto.") }, "Apri ora"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "closed" }, "Evento chiuso.") }, "Chiudi"),
          h("button", { type: "button", class: "btn btn-ghost", onclick: call("/admin/legendary/mode", { mode: "auto" }, "Evento in automatico.") }, "Automatico (orario)"),
          danger("Azzera vincitori", "/admin/legendary/reset", "Vincitori azzerati."))),
      backups(backupList, call, draw),
      fold("admin-reset", "Reset", false,
        h("div", { class: "actions" }, danger("Cancella giocatori e partite", "/admin/reset-game", "Gioco azzerato."),
          danger("Azzera la gara (cancella segnalazioni e punteggi)", "/admin/reset-contest", "Gara azzerata."))));
  };
  await draw();
  return page("admin", "Admin", root);
}
