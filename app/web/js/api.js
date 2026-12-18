import { API_BASE } from "./config.js";
import { outsiderNotice } from "./ui.js";

const KEY = "gceb.session";

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; }
}

export const session = {
  get data() { return read(); },
  get token() { return read()?.token || null; },
  get email() { return read()?.email || ""; },
  get name() { return read()?.name || ""; },
  get role() { return read()?.role || ""; },
  get squad() { return read()?.squad || ""; },
  save(token, trainer) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ token, email: trainer.email, name: trainer.name, role: trainer.role, squad: trainer.squad, id: trainer.id }));
    } catch { /* private mode */ }
  },
  clear() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    fetch(`${API_BASE}/auth/logout`, { method: "POST" }).catch(() => {}); // the browser's login cookie goes too
  },
};

export class ApiError extends Error {
  constructor(status, code, detail) {
    super(detail || code || `HTTP ${status}`);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = "GET", body, query } = {}) {
  const url = new URL(API_BASE + path, window.location.origin);
  Object.entries(query || {}).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && url.searchParams.set(k, v));
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && session.token && path !== "/auth/login") {
      session.clear();
      window.location.hash = "#/login";
    }
    if (res.status === 403 && data.code === "NOT_COMPANY_EMAIL") {
      session.clear();
      outsiderNotice(data.detail);
    }
    const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join(", ") : data.detail;
    // No JSON answer (the server is restarting, or an unexpected error): say so instead of a bare code
    const fallback = res.status >= 500 ? `Il server non ha risposto bene (HTTP ${res.status}): riprova tra qualche secondo.` : undefined;
    throw new ApiError(res.status, data.code || (data.detail ? "VALIDATION_ERROR" : `HTTP_${res.status}`), detail || fallback);
  }
  return data;
}
