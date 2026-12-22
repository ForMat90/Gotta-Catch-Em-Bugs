import { api } from "../api.js";
import { h, page, rarityTag, toast, typeTag } from "../ui.js";
import { sprite } from "../sprite.js";
import { dress } from "../dress.js";

function card(b, refresh, items = {}, i = 0) {
  const name = b.nickname || b.species.name;
  const release = async () => {
    try {
      await api(`/team/${b.id}`, { method: "DELETE" });
      toast(`${name} è tornato nel codice selvaggio.`);
      refresh();
    } catch (err) { toast(err.message, "error"); }
  };
  const nick = h("input", { class: "input nickname-input", id: `nickname-input-${b.id}`, name: "nickname", value: b.nickname || "", placeholder: "soprannome", maxlength: 32, testid: "nickname-input", "aria-label": `Soprannome di ${name}` });
  const confirmRow = h("div", { class: "confirm", id: `release-confirm-${b.id}`, testid: "release-confirm", hidden: true },
    h("span", {}, `Liberare ${name}?`),
    h("button", { type: "button", class: "btn btn-danger", id: `release-yes-${b.id}`, testid: "release-yes", onclick: release }, "Sì, liberalo"),
    h("button", { type: "button", class: "btn btn-ghost", id: `release-no-${b.id}`, testid: "release-no", onclick: release }, "No"));

  return h("article", { class: "card bugmon-card team-card", id: `team-card-${b.id}`, testid: `team-card-${b.id}`, "data-id": b.id, "data-species": b.species.slug },
    i === 5 ? sprite(b.species) : dress(sprite(b.species), b.outfit, items),
    h("h3", { class: "bugmon-name", id: `bugmon-name-${b.id}`, testid: "bugmon-name" }, name),
    h("p", { class: "muted bugmon-level", id: `bugmon-level-${b.id}`, testid: "bugmon-level" }, `${b.species.name} · Lv. ${b.level}`),
    h("div", { class: "tags" }, typeTag(b.species.type), rarityTag(b.species.rarity)),
    h("div", { class: "bar xp", testid: "xp-bar", title: `${b.xp} XP`, "data-xp": b.xp }, h("span", { style: { width: `${b.xp % 100}%` } })),
    h("dl", { class: "stats", testid: "stats" },
      ...Object.entries(b.stats).flatMap(([k, v]) => [h("dt", {}, k.toUpperCase()), h("dd", { class: `stat stat-${k}`, testid: `stat-${k}` }, v)])),
    h("form", { class: "inline nickname-form", id: `nickname-form-${b.id}`, testid: "nickname-form", onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api(`/team/${b.id}`, { method: "PATCH", body: { nickname: nick.value } });
        toast("Soprannome salvato.", "ok");
        refresh();
      } catch (err) { toast(err.message, "error"); }
    } }, nick, h("button", { class: "btn btn-ghost", id: `nickname-save-${b.id}`, testid: "nickname-save" }, "Salva")),
    h("div", { class: "actions" },
      h("button", { type: "button", class: "btn btn-primary", id: `battle-button-${b.id}`, testid: "battle-button", onclick: async () => {
        try {
          const battle = await api("/battles", { method: "POST", body: { bugmon_id: b.id } });
          window.location.hash = `#/battle/${battle.id}`;
        } catch (err) { toast(err.message, "error"); }
      } }, "Combatti"),
      h("button", { type: "button", class: "btn btn-ghost btn-danger-outline", id: `release-button-${b.id}`, testid: "release-button", onclick: () => { confirmRow.hidden = false; } }, "Libera")),
    confirmRow);
}

export async function teamView() {
  const container = h("div", { id: "team-container" });
  const refresh = async () => {
    const [team, me, all] = await Promise.all([api("/team"), api("/auth/me"), api("/emporio/items").catch(() => [])]);
    const items = Object.fromEntries(all.map((x) => [x.id, x]));
    container.replaceChildren(
      h("div", { class: "toolbar" },
        h("p", { id: "team-count", testid: "team-count" }, `${team.length} / 6 Bugmon`),
        h("p", { class: "muted", id: "trainer-record", testid: "trainer-record" }, `${me.points} punti · ${me.wins} vittorie · ${me.losses} sconfitte`),
        h("a", { href: "#/centro", class: "btn btn-ghost", id: "go-centro", testid: "go-centro" }, "Centro Bugmon"),
        h("a", { href: "#/leaderboard", class: "btn btn-ghost", id: "go-leaderboard", testid: "go-leaderboard" }, "Vedi classifica")),
      h("div", { class: "grid", id: "team-grid", testid: "team-grid" }, team.map((b, i) => card(b, refresh, items, i))));
  };
  await refresh();
  return page("team", "Il tuo team", container);
}
