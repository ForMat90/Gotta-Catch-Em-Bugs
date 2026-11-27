import { api, session } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";

export async function legendaryView() {
  const info = await api("/legendary");
  const species = await api(`/bugdex/${info.species.slug}`);
  const status = h("p", { class: "message", testid: "legendary-status" },
    info.available ? "Heisenbug è libero. Ne esiste uno solo: il primo che lo prende lo tiene." : `Catturato da ${info.owner}.`);
  const button = h("button", { testid: "catch-legendary", disabled: !info.available || !session.token }, "Prova a catturarlo");
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await api("/legendary/catch", { method: "POST" });
      status.textContent = "Ce l'hai fatta: Heisenbug è tuo!";
      toast("Leggendario catturato!", "ok");
    } catch (err) {
      status.textContent = err.message;
    }
  });
  return page("Il leggendario",
    h("div", { class: "card stage legendary", testid: "legendary-stage" },
      h("div", { class: "art" }, sprite(species, { size: 200 })),
      h("h2", {}, species.name), h("p", { class: "muted" }, species.description), status, button));
}
