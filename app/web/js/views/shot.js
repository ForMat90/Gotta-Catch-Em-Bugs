// Screenshots for bug reports: pick or paste an image, shrink it in the browser, show it later.
import { api } from "../api.js";
import { h, toast } from "../ui.js";

const MAX_SIDE = 1600;

/** Shrinks an image file to a JPEG data URL (at most 1600 px a side, about 1 MB). */
export function shrink(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) { reject(new Error("Serve un'immagine (PNG, JPEG o WebP).")); return; }
    if (file.type === "image/webp") { reject(new Error("Formato non supportato.")); return; }
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      let q = 0.85, out = c.toDataURL("image/jpeg", q);
      while (out.length > 1_300_000 && q > 0.4) { q -= 0.15; out = c.toDataURL("image/jpeg", q); }
      resolve(out);
    };
    img.onerror = () => reject(new Error("Non riesco a leggere questa immagine."));
    img.src = URL.createObjectURL(file);
  });
}

/** The form field: choose a file or paste with Ctrl+V. value() gives the data URL or null. */
export function screenshotField() {
  let data = null;
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", id: "report-screenshot", testid: "report-screenshot", class: "input" });
  const preview = h("div", { class: "shot-preview", id: "report-screenshot-preview", testid: "report-screenshot-preview" });
  const set = (url) => {
    data = url;
    if (!url) { preview.replaceChildren(); file.value = ""; return; }
    const remove = h("button", { type: "button", class: "btn btn-ghost small", id: "report-screenshot-remove" }, "Togli lo screenshot");
    remove.addEventListener("click", () => set(null));
    preview.replaceChildren(h("img", { src: url, alt: "Anteprima dello screenshot" }), remove);
  };
  const take = async (f) => { try { set(await shrink(f)); } catch (err) { toast(err.message, "error"); } };
  file.addEventListener("change", () => file.files[0] && take(file.files[0]));
  const onPaste = (e) => {
    if (!file.isConnected) { removeEventListener("paste", onPaste); return; }
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (item) { e.preventDefault(); take(item.getAsFile()); }
  };
  addEventListener("paste", onPaste);
  const el = h("div", { class: "shot-field" }, file,
    h("p", { class: "muted small", id: "report-screenshot-hint" }, "Facoltativo: PNG, JPEG o WebP. Puoi anche incollarlo con Ctrl+V (per esempio dopo Win+Shift+S)."), preview);
  return { el, value: () => data, clear: () => set(null) };
}

/** A small "see screenshot" button for a report row. */
export function screenshotButton(report) {
  if (!report.has_screenshot) return "";
  const b = h("button", { type: "button", class: "btn btn-ghost small", testid: "report-screenshot-open" }, "📷 Screenshot");
  b.addEventListener("click", async () => {
    try {
      const { data } = await api(`/reports/${report.id}/screenshot`);
      const close = h("button", { type: "button", class: "btn btn-primary" }, "Chiudi");
      // Zoom: + and − buttons, mouse wheel with Ctrl, or a click on the image (fit / 200%). When zoomed, drag the scroll bars or the wheel to move.
      const img = h("img", { src: data, alt: `Screenshot: ${report.title}`, testid: "shot-image" });
      const stage = h("div", { class: "shot-stage", testid: "shot-stage" }, img);
      const level = h("span", { class: "shot-level", testid: "shot-level" }, "");
      let zoom = 0; // 0 = fit the screen, otherwise a factor of the image's real size
      const apply = () => {
        stage.classList.toggle("zoomed", zoom > 0);
        img.style.width = zoom > 0 ? `${Math.round(img.naturalWidth * zoom)}px` : "";
        level.textContent = `${Math.round((zoom || (img.naturalWidth ? img.clientWidth / img.naturalWidth : 1)) * 100)}%`;
      };
      const step = (d) => { const cur = zoom || Math.min(1, img.clientWidth / img.naturalWidth); zoom = Math.min(4, Math.max(0.25, Math.round((cur + d) * 4) / 4)); apply(); };
      const btn = (label, title, fn, id) => { const b = h("button", { type: "button", class: "btn btn-ghost", title, testid: id }, label); b.addEventListener("click", fn); return b; };
      img.addEventListener("click", () => { zoom = zoom ? 0 : 2; apply(); });
      stage.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); step(e.deltaY < 0 ? 0.25 : -0.25); } }, { passive: false });
      const tools = h("div", { class: "shot-tools" }, btn("−", "Rimpicciolisci", () => step(-0.25), "shot-zoom-out"), level,
        btn("+", "Ingrandisci", () => step(0.25), "shot-zoom-in"), btn("Adatta", "Adatta allo schermo", () => { zoom = 0; apply(); }, "shot-zoom-fit"), close);
      const box = h("div", { class: "shot-lightbox", role: "dialog", "aria-label": "Screenshot della segnalazione" }, stage, tools);
      const done = () => { box.remove(); removeEventListener("keydown", esc); };
      const esc = (e) => { if (e.key === "Escape") done(); };
      close.addEventListener("click", done); box.addEventListener("click", (e) => { if (e.target === box) done(); });
      addEventListener("keydown", esc);
      document.body.append(box); close.focus();
      if (img.complete) apply(); else img.addEventListener("load", apply, { once: true });
    } catch (err) { toast(err.message, "error"); }
  });
  return b;
}
