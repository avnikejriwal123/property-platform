// The whole Aangan API, running inside Next.js (so the site needs only Vercel + Supabase).
// Every request to /api/* is handled by app/api/[[...path]]/route.js -> handleApi().
// Supabase stays the database, login and file storage. We talk to it with the PUBLISHABLE key plus the user's own login token,
// so Row Level Security still decides who can see and change what. There is no secret key anywhere in this app.
import { Router, dispatch } from "./express-lite.js";
import { attachUser, getFeatures, supabaseUrl, supabaseKey } from "./supabase.js";
import listings from "./routes/listings.js";
import me from "./routes/me.js";
import seller from "./routes/seller.js";

const own = Router();
own.get("/health", async (_req, res) => {
  const started = Date.now();
  try {
    const r = await fetch(`${supabaseUrl()}/rest/v1/properties_feed?select=id&limit=1`, { headers: { apikey: supabaseKey() } });
    res.json({ server: "ok", supabase: r.ok ? "ok" : `error ${r.status}`, ms: Date.now() - started });
  } catch { res.status(502).json({ server: "ok", supabase: "unreachable", ms: Date.now() - started }); }
});
own.get("/meta", async (_req, res) => res.json(await getFeatures()));    // which database features exist right now
own.post("/ai/chat", (_req, res) => res.status(501).json({ error: "AI assistant is not built yet (Stage 3)." }));

const routes = [...own.routes, ...listings.routes, ...me.routes, ...seller.routes];
export const handleApi = (request) => dispatch(request, routes, (req, res) => attachUser(req, res, () => {}));
