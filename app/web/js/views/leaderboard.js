import { api } from "../api.js";
import { h, page, select, SQUAD_LABEL } from "../ui.js";

export async function leaderboardView() {
  const limit = select("leaderboard-limit", [[10, "Top 10"], [20, "Top 20"], [50, "Top 50"]], { "aria-label": "Quanti allenatori" });
  const body = h("tbody", { id: "leaderboard-rows", testid: "leaderboard-rows" });
  const draw = async () => {
    const rows = await api("/leaderboard", { query: { limit: limit.value } });
    rows.sort((a, b) => String(b.points).localeCompare(String(a.points)));
    body.replaceChildren(...rows.map((r, i) => h("tr", { id: `leaderboard-row-${i + 1}`, testid: `leaderboard-row-${i + 1}`, "data-id": r.id },
      h("td", { testid: "rank" }, i + 1), h("td", { testid: "name" }, r.name), h("td", { testid: "squad" }, SQUAD_LABEL[r.squad] || "—"),
      h("td", { testid: "points" }, r.points), h("td", { testid: "wins" }, r.wins), h("td", { testid: "caught" }, r.caught))));
  };
  limit.addEventListener("change", draw);
  await draw();
  return page("leaderboard", "Classifica", h("div", { class: "toolbar" }, limit),
    h("table", { class: "card table", id: "leaderboard-table", testid: "leaderboard-table" },
      h("thead", {}, h("tr", {}, ["#", "Allenatore", "Squadra", "Punti", "Vitorie", "Bugmon"].map((t) => h("th", { scope: "col" }, t)))), body));
}
