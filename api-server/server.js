// Aangan Node.js server (Express).
//  - serves the website from ../byop-app
//  - /api/*  : every data request the website makes (listings, favourites, enquiries, visits, seller tools)
// Supabase stays the database, login and file storage. This server talks to it with the
// PUBLISHABLE key plus the user's own login token, so database security rules still apply.
//
// Run:  cd api-server && npm install && npm start      then open http://localhost:3000
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachUser, getFeatures, SUPABASE_URL, SUPABASE_KEY } from "./lib/supabase.js";
import listings from "./routes/listings.js";
import me from "./routes/me.js";
import seller from "./routes/seller.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const app = express();

// ---- API ----
const api = express.Router();
api.use(express.json({ limit: "200kb" }));
api.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });   // API answers are never cached
api.use(attachUser);

api.get("/health", async (_req, res) => {
  const started = Date.now();
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/properties_feed?select=id&limit=1`, { headers: { apikey: SUPABASE_KEY } });
    res.json({ server: "ok", supabase: r.ok ? "ok" : `error ${r.status}`, ms: Date.now() - started });
  } catch {
    res.status(502).json({ server: "ok", supabase: "unreachable", ms: Date.now() - started });
  }
});
// Which database features exist right now (the website hides what isn't there yet)
api.get("/meta", async (_req, res) => res.json(await getFeatures()));

api.use(listings);
api.use(me);
api.use(seller);

api.post("/ai/chat", (_req, res) => {
  // Stage 3: will call the Claude API using process.env.ANTHROPIC_API_KEY (never sent to the browser).
  res.status(501).json({ error: "AI assistant is not built yet (Stage 3)." });
});
api.use((_req, res) => res.status(404).json({ error: "Not found" }));
api.use((err, _req, res, _next) => {                                   // bad JSON etc.
  res.status(err.status || 400).json({ error: err.type === "entity.parse.failed" ? "Bad request." : err.message || "Bad request." });
});
app.use("/api", api);

// ---- Website (static files) ----
const siteDir = path.join(__dirname, "..", "byop-app");
app.use(express.static(siteDir, {
  setHeaders: (res, file) => {
    // the service worker and manifest must never be cached, so updates reach users
    if (/(sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader("Cache-Control", "no-cache");
  },
}));

app.listen(PORT, () => console.log(`Aangan running at http://localhost:${PORT}`));
