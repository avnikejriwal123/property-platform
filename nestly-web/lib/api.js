// Talking to the back end.
//  - LOGIN uses supabase-js directly (it keeps the session in the browser).
//  - ALL DATA goes through our Node.js API at /api/... (Next.js forwards it to api-server).
import { createClient } from "@supabase/supabase-js";

// Only the PUBLISHABLE key is ever used here (it comes from byop-app/js/config.js via next.config.mjs).
export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_KEY);

// Call our API. Sends the login token so the database knows who is asking.
// `body` can be a plain object (sent as JSON) or FormData (file uploads).
export async function api(method, path, body) {
  const headers = {};
  const { data } = await supabase.auth.getSession();
  if (data.session) headers.Authorization = "Bearer " + data.session.access_token;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch("/api" + path, { method, headers, body: payload, cache: "no-store" });
  let out = null;
  try { out = await res.json(); } catch {}
  if (!res.ok) {
    const e = new Error((out && out.error) || (res.status >= 500 ? "The API server isn't answering. Is it running (cd api-server && npm start)?" : `Request failed (${res.status})`));
    e.code = out && out.code; e.status = res.status; e.body = out; throw e;
  }
  return out;
}

// Search filters object -> query string (empty values are left out)
export function toQuery(f) {
  const clean = {};
  Object.entries(f || {}).forEach(([k, v]) => { if (v && !(Array.isArray(v) && !v.length)) clean[k] = Array.isArray(v) ? v.join(",") : v; });
  return new URLSearchParams(clean).toString();
}
// The home page starts this request from <head> (see app/layout.js), so the homes arrive while the intro plays
export const searchListings = (f) => {
  const qs = toQuery(f);
  if (!qs && typeof window !== "undefined" && window.__homes) { const p = window.__homes; window.__homes = null; return p; }
  return api("GET", "/properties?" + qs);
};
export const getByIds = (ids) => (ids.length ? api("GET", "/properties/by-ids?ids=" + ids.join(",")) : Promise.resolve([]));
export async function getListing(id) {
  try { return await api("GET", `/properties/${id}`); }
  catch (e) { if (e.status === 404) return null; throw e; }
}

// ---- visit slots: 30 min, 9:00 AM – 7:30 PM India time ----
export function buildSlots(dateStr) {
  const out = [];
  for (let h = 9; h <= 19; h++) for (const m of [0, 30]) {
    const hh = String(h).padStart(2, "0"), mm = String(m).padStart(2, "0"), hour12 = h % 12 === 0 ? 12 : h % 12;
    out.push({ label: `${hour12}:${mm} ${h < 12 ? "AM" : "PM"}`, iso: `${dateStr}T${hh}:${mm}:00+05:30` });
  }
  return out;
}
