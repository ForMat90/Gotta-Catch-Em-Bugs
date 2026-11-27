import { api } from "../api.js";
import { h, page } from "../ui.js";

export async function leaderboardView() {
  const limit = h("select", { testid: "leaderboard-limit" }, [10, 20, 50].map((n) => h("option", { value: n }, `Top ${n}`)));
  const body = h("tbody", { testid: "leaderboard-rows" });
  const draw = async () => {
    const rows = await api("/leaderboard", { query: { limit: limit.value } });
    body.replaceChildren(...rows.map((r) => h("tr", { testid: `leaderboard-row-${r.rank}` },
      h("td", { testid: "rank" }, r.rank), h("td", { testid: "username" }, r.username),
      h("td", { testid: "points" }, r.points), h("td", { testid: "wins" }, r.wins), h("td", { testid: "caught" }, r.caught))));
  };
  limit.addEventListener("change", draw);
  await draw();
  return page("Classifica", h("div", { class: "toolbar" }, limit),
    h("table", { class: "card table", testid: "leaderboard-table" },
      h("thead", {}, h("tr", {}, ["#", "Allenatore", "Punti", "Vittorie", "Bugmon"].map((t) => h("th", {}, t)))), body));
}
