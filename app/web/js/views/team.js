import { api } from "../api.js";
import { h, page, rarityTag, toast, typeTag } from "../ui.js";
import { sprite } from "../sprite.js";

function xpBar(b) {
  const pct = b.xp % 100;
  return h("div", { class: "bar xp", testid: "xp-bar", title: `${b.xp} XP` }, h("span", { style: { width: `${pct}%` } }));
}

function card(b, refresh) {
  const name = b.nickname || b.species.name;
  const nickInput = h("input", { value: b.nickname || "", placeholder: "soprannome", maxlength: 32, testid: "nickname-input" });
  const confirmRow = h("div", { class: "confirm", testid: "release-confirm", hidden: true },
    h("span", {}, `Liberare ${name}?`),
    h("button", { class: "danger", testid: "release-yes", onclick: async () => {
      try {
        await api(`/team/${b.id}`, { method: "DELETE" });
        toast(`${name} è tornato nel codice selvaggio.`);
        refresh();
      } catch (err) { toast(err.message, "error"); }
    } }, "Sì, liberalo"),
    h("button", { class: "ghost", testid: "release-no", onclick: () => { confirmRow.hidden = true; } }, "No"));

  return h("article", { class: "card bugmon", testid: `team-card-${b.id}`, "data-species": b.species.slug },
    sprite(b.species),
    h("h3", { testid: "bugmon-name" }, name),
    h("p", { class: "muted", testid: "bugmon-level" }, `${b.species.name} · Lv. ${b.level}`),
    h("div", { class: "tags" }, typeTag(b.species.type), rarityTag(b.species.rarity)),
    xpBar(b),
    h("dl", { class: "stats", testid: "stats" },
      ...Object.entries(b.stats).flatMap(([k, v]) => [h("dt", {}, k.toUpperCase()), h("dd", { testid: `stat-${k}` }, v)])),
    h("form", { class: "inline", testid: "nickname-form", onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api(`/team/${b.id}`, { method: "PATCH", body: { nickname: nickInput.value } });
        toast("Soprannome salvato.", "ok");
        refresh();
      } catch (err) { toast(err.message, "error"); }
    } }, nickInput, h("button", { class: "ghost", testid: "nickname-save" }, "Salva")),
    h("div", { class: "actions" },
      h("button", { testid: "battle-button", onclick: async () => {
        try {
          const battle = await api("/battles", { method: "POST", body: { bugmon_id: b.id } });
          window.location.hash = `#/battle/${battle.id}`;
        } catch (err) { toast(err.message, "error"); }
      } }, "Combatti"),
      h("button", { class: "ghost danger", testid: "release-button", onclick: () => { confirmRow.hidden = false; } }, "Libera")),
    confirmRow,
  );
}

export async function teamView() {
  const container = h("div");
  const refresh = async () => {
    const [team, me] = await Promise.all([api("/team"), api("/auth/me")]);
    container.replaceChildren(
      h("div", { class: "toolbar" },
        h("p", { testid: "team-count" }, `${team.length} / 6 Bugmon`),
        h("p", { class: "muted", testid: "trainer-record" }, `${me.points} punti · ${me.wins} vittorie · ${me.losses} sconfitte`)),
      h("div", { class: "grid", testid: "team-grid" }, team.map((b) => card(b, refresh))),
    );
  };
  await refresh();
  return page("Il tuo team", container);
}
