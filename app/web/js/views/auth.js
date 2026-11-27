import { api, session } from "../api.js";
import { h, page, toast } from "../ui.js";
import { sprite } from "../sprite.js";

export function loginView() {
  const error = h("p", { class: "error", testid: "login-error", hidden: true });
  const form = h("form", { class: "card form", testid: "login-form" },
    h("label", {}, "Username", h("input", { name: "username", testid: "login-username", autocomplete: "username", required: true })),
    h("label", {}, "Password", h("input", { name: "password", type: "password", testid: "login-password", autocomplete: "current-password", required: true })),
    error,
    h("button", { type: "submit", testid: "login-submit" }, "Entra"),
    h("p", { class: "muted" }, "Non hai un account? ", h("a", { href: "#/register", testid: "go-register" }, "Diventa allenatore")),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      const { access_token } = await api("/auth/login", { method: "POST", body: data });
      session.save(access_token, data.username);
      toast(`Bentornato, ${data.username}!`, "ok");
      window.location.hash = "#/hunt";
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    }
  });
  return page("Login", form);
}

export async function registerView() {
  const starters = await Promise.all(["null-pointer", "memory-leak", "div-storto"].map((s) => api(`/bugdex/${s}`)));
  let chosen = null;
  const error = h("p", { class: "error", testid: "register-error", hidden: true });

  const picks = starters.map((s) => {
    const card = h("button", { type: "button", class: "starter", testid: `starter-${s.slug}`, "aria-pressed": "false" },
      sprite(s, { size: 90 }), h("strong", {}, s.name), h("small", {}, s.description));
    card.addEventListener("click", () => {
      chosen = s.slug;
      document.querySelectorAll(".starter").forEach((c) => c.setAttribute("aria-pressed", String(c === card)));
    });
    return card;
  });

  const form = h("form", { class: "card form", testid: "register-form" },
    h("label", {}, "Username (3-20 caratteri: lettere, numeri, - e _)",
      h("input", { name: "username", testid: "register-username", required: true })),
    h("label", {}, "Password (almeno 8 caratteri)",
      h("input", { name: "password", type: "password", testid: "register-password", required: true })),
    h("p", { class: "label" }, "Scegli il tuo primo Bugmon"),
    h("div", { class: "starters", testid: "starter-list" }, picks),
    error,
    h("button", { type: "submit", testid: "register-submit" }, "Inizia l'avventura"),
    h("p", { class: "muted" }, "Hai già un account? ", h("a", { href: "#/login", testid: "go-login" }, "Fai login")),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    if (!chosen) {
      error.textContent = "Scegli un Bugmon iniziale.";
      error.hidden = false;
      return;
    }
    try {
      await api("/auth/register", { method: "POST", body: { ...data, starter: chosen } });
      const { access_token } = await api("/auth/login", { method: "POST", body: data });
      session.save(access_token, data.username);
      toast("Benvenuto nel mondo dei bug!", "ok");
      window.location.hash = "#/team";
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    }
  });
  return page("Nuovo allenatore", form);
}
