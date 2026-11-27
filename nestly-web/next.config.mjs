// Next.js settings for the Nestly website.
//
// 1. The Supabase URL + PUBLISHABLE key are read from ONE place: byop-app/js/config.js
//    (or from env vars NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_KEY when deploying).
// 2. Every request to /api/... is passed on to the Node.js API server (api-server/),
//    which runs on http://localhost:3000 by default. Set API_URL to change it.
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
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || cfg.url;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || cfg.key;
if (/service_role|sb_secret_/i.test(SUPABASE_KEY || "")) throw new Error("Refusing to build: that is a SECRET key. Use the publishable key only.");
const API_URL = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY: SUPABASE_KEY },
  turbopack: { root: __dirname },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    // the service worker and manifest must never be cached, so updates reach users
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
