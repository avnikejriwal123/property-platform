// Next.js settings for the Aangan website.
//
// 1. The Supabase URL + PUBLISHABLE key are read from ONE place: byop-app/js/config.js
//    (or from env vars NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_KEY when deploying).
// 2. /api/... is handled by Next.js itself (app/api/[[...path]]/route.js + server/): no separate API server and no API_URL.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function readConfig() {
  try {
    const text = fs.readFileSync(path.join(__dirname, "..", "byop-app", "js", "config.js"), "utf8");
    const pick = (name) => (text.match(new RegExp(`${name}:\\s*"([^"]+)"`)) || [])[1];
    return { url: pick("SUPABASE_URL"), key: pick("SUPABASE_KEY") };
  } catch { return {}; }
}
const cfg = readConfig();
// Forgiving: a pasted address may have a trailing slash or a path like /rest/v1 (that breaks every request); keep only https://<project>.supabase.co
const cleanUrl = (u) => { try { return new URL(String(u).trim().replace(/^["\']|["\']$/g, "")).origin; } catch { return u; } };
const cleanKey = (k) => (k ? String(k).trim().replace(/^["\']|["\']$/g, "") : k);
const SUPABASE_URL = cleanUrl(process.env.NEXT_PUBLIC_SUPABASE_URL || cfg.url);
const SUPABASE_KEY = cleanKey(process.env.NEXT_PUBLIC_SUPABASE_KEY || cfg.key);
if (/service_role|sb_secret_/i.test(SUPABASE_KEY || "")) throw new Error("Refusing to build: that is a SECRET key. Use the publishable key only.");

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY: SUPABASE_KEY },
  turbopack: { root: __dirname },
  async headers() {
    // the service worker and manifest must never be cached, so updates reach users
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
