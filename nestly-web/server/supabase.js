// Shared helpers for talking to Supabase from the Node server.
//
// SECURITY: we only use the PUBLISHABLE key (the same one the website uses).
// When a user is logged in, the browser sends their login token and we pass it on to
// Supabase, so the database's Row Level Security rules still decide what they can see/do.
// We NEVER use the service_role / secret key.
import { createClient } from "@supabase/supabase-js";

// URL + PUBLISHABLE key come from environment variables (Vercel: Settings -> Environment Variables).
// There is NO secret key anywhere in this app: Supabase's own Row Level Security protects the data.
const cfg = () => {
  let url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_KEY;
  try { url = new URL(String(url).trim()).origin; } catch {}            // forgiving: drop a trailing slash or a pasted /rest/v1
  if (key) key = String(key).trim().replace(/^["']|["']$/g, "");
  if (!url || !key) throw new ApiError(500, "Server setup is incomplete (Supabase address or key is missing).");
  if (/service_role|sb_secret_/i.test(key)) throw new ApiError(500, "Refusing to run: that is a SECRET key. Use the publishable key only.");
  return { url, key };
};
export const BUCKET = process.env.SUPABASE_BUCKET || "property-images";
// functions (not constants), so the build never needs the variables
export const supabaseUrl = () => cfg().url;
export const supabaseKey = () => cfg().key;

// A Supabase client that acts as this user (or as a guest when token is null).
export function clientFor(token) {
  const { url, key } = cfg();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : {},
  });
}

// ---------- errors ----------
export class ApiError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
// Throw if Supabase returned an error.
export function check({ data, error }) {
  if (error) throw error;
  return data;
}
// Turn any error into a JSON reply the website can show.
export function sendError(res, e) {
  if (e instanceof ApiError) return res.status(e.status).json({ error: e.message, code: e.code });
  const code = e && e.code;
  let status = 400, msg = (e && e.message) || "Something went wrong";
  if (code === "23505") { status = 409; msg = "That time was just booked. Please pick another."; }
  else if (code === "42501" || code === "PGRST301") status = 403;
  else if (!code) { status = 500; console.error(e); msg = "Server error. Please try again."; }
  res.status(status).json({ error: msg, code });
}
// Wrap an async route so errors become JSON replies.
export const handle = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => sendError(res, e));

// ---------- login ----------
// Every request gets req.sb (a Supabase client acting as the caller) and req.user (or null).
export async function attachUser(req, res, next) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  req.token = m ? m[1] : null;
  req.sb = clientFor(req.token);
  req.user = null;
  if (req.token) {
    try {
      const { data } = await req.sb.auth.getUser(req.token);   // asks Supabase if the token is real
      req.user = data && data.user ? data.user : null;
    } catch {
      return res.status(502).json({ error: "Couldn't reach the login service. Please retry." });
    }
  }
  next();
}
export function requireUser(req) {
  if (!req.user) throw new ApiError(401, "Please log in first.");
  return req.user;
}

// ---------- which database features exist? ----------
// The website works with the original tables, and switches on Stage 1 features
// (categories, 360° tours, verification, view counts) once those migrations are pushed.
let features = null, featuresAt = 0;
export async function getFeatures() {
  if (features && Date.now() - featuresAt < 60_000) return features;
  const sb = clientFor(null);
  const col = await sb.from("properties_feed").select("category, verification_status, view_count, sale_price").limit(1);
  const pano = await sb.from("property_panoramas").select("id").limit(1);
  // visit_events is only readable by logged-in users, so "permission denied" (42501) still means the table exists
  const ev = await sb.from("visit_events").select("id").limit(1);
  const visits = !ev.error || ev.error.code === "42501";
  const scenes = await sb.from("tour_scenes").select("id").limit(1);
  const tourCols = await sb.from("properties_feed").select("has_tour, is_demo").limit(1);
  features = { stage1: !col.error, panoramas: !pano.error, visits, tours: !scenes.error && !tourCols.error };
  featuresAt = Date.now();
  return features;
}

