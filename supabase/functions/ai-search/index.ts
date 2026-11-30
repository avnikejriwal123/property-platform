// Supabase Edge Function "ai-search"
// Turns a typed or spoken search (English, Hindi, Hinglish) into home-search filters using a small
// instruct model on Cloudflare Workers AI. Secrets (set in Supabase, never in the app):
//   CF_ACCOUNT_ID, CF_API_TOKEN      optional: CF_MODEL (default below)
// It is called by our Node API with the publishable key (no login needed), so it is deployed with
// --no-verify-jwt and defends itself: empty/long input is rejected, answers are validated, and
// identical searches are cached for a day to save the free daily quota.

const MODEL = Deno.env.get("CF_MODEL") || "@cf/meta/llama-3.1-8b-instruct-fast";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };

const PROPERTY_TYPES = ["apartment", "independent_house", "villa", "plot"];
const FURNISHING = ["unfurnished", "semi_furnished", "fully_furnished"];
const SORTS = ["recommended", "newest", "price_asc", "price_desc"];
const AMENITIES = ["parking", "lift", "security", "cctv", "power backup", "gym", "swimming pool", "balcony", "garden", "clubhouse", "play area", "pet friendly"];
const CITY_ALIAS: Record<string, string> = { bangalore: "Bengaluru", bengaluru: "Bengaluru", bombay: "Mumbai", gurgaon: "Gurugram", madras: "Chennai", "new delhi": "Delhi", calcutta: "Kolkata" };

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });

// ---- places we really have (read with the caller's publishable key; cached 10 min) ----
type Place = { city: string; locality: string | null };
let placesCache: { at: number; rows: Place[] } | null = null;
async function getPlaces(apikey: string): Promise<Place[]> {
  if (placesCache && Date.now() - placesCache.at < 600_000) return placesCache.rows;
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/properties_feed?select=city,locality&limit=500`, { headers: { apikey, Authorization: `Bearer ${apikey}` } });
    const rows = r.ok ? await r.json() : [];
    placesCache = { at: Date.now(), rows: Array.isArray(rows) ? rows : [] };
  } catch { placesCache = { at: Date.now(), rows: [] }; }
  return placesCache.rows;
}

// ---- one-day cache for identical searches (per running instance) ----
const cache = new Map<string, { exp: number; filters: unknown }>();

const SYSTEM = (places: Place[]) => `You turn a home-search request into JSON filters for an Indian property site. The request may be English, Hindi (Devanagari) or Hinglish.
Return ONLY a JSON object using these keys (omit a key if the user did not say it):
- listing_type: "rent" or "sale". kiraye pe / kiraya / rent / lease = rent. khareedna / kharidna / buy / sale / bechna = sale.
- city, locality: use the exact spelling from this list of places we have: ${JSON.stringify(places.slice(0, 80))}. Bangalore = Bengaluru. "Indiranagar mein" = locality Indiranagar.
- property_type: apartment (flat, apartment), independent_house (house, bungalow), villa, plot.
- bedrooms_min: integer (2BHK = 2, studio = 0).
- bathrooms_min: integer.
- price_min, price_max: rupees as plain numbers. 50k = 50000, 50 hazaar = 50000, 1 lakh = 100000, 80 lakh = 8000000, 1.5 crore = 15000000. "X tak", "under X", "within X", "budget X" = price_max. "above X" = price_min.
- furnishing: "unfurnished", "semi_furnished" or "fully_furnished" (furnished = fully_furnished).
- amenities: array from ${JSON.stringify(AMENITIES)}.
- has_tour: true if they want a virtual tour.
- sort: "price_asc" (sasta, cheapest, low price), "price_desc" (most expensive, mehenga), "newest", otherwise omit.
Never invent values. Output JSON only, no words.`;

const SCHEMA = {
  type: "object",
  properties: {
    listing_type: { type: "string" }, city: { type: "string" }, locality: { type: "string" }, property_type: { type: "string" },
    bedrooms_min: { type: "integer" }, bathrooms_min: { type: "integer" }, price_min: { type: "number" }, price_max: { type: "number" },
    furnishing: { type: "string" }, amenities: { type: "array", items: { type: "string" } }, has_tour: { type: "boolean" }, sort: { type: "string" },
  },
};

// ---- check the model's answer against allowed values; drop anything unknown ----
function validate(raw: any, places: Place[]) {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return out;
  const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 60) : "");
  const int = (v: unknown, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  const money = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n <= 1e10 ? n : null; };
  const lt = str(raw.listing_type).toLowerCase(); if (lt === "rent" || lt === "sale") out.listing_type = lt;
  const cityIn = str(raw.city).toLowerCase(), locIn = str(raw.locality).toLowerCase();
  const cities = [...new Set(places.map((p) => p.city))];
  const city = cities.find((c) => c.toLowerCase() === (CITY_ALIAS[cityIn] || cityIn).toLowerCase());
  if (city) out.city = city;
  const locHit = places.find((p) => p.locality && p.locality.toLowerCase() === locIn && (!city || p.city === city));
  if (locHit) { out.locality = locHit.locality; if (!out.city) out.city = locHit.city; }
  const pt = str(raw.property_type).toLowerCase(); if (PROPERTY_TYPES.includes(pt)) out.property_type = pt;
  const bd = int(raw.bedrooms_min, 0, 10); if (bd !== null) out.bedrooms_min = bd;
  const ba = int(raw.bathrooms_min, 1, 10); if (ba !== null) out.bathrooms_min = ba;
  let lo = money(raw.price_min), hi = money(raw.price_max);
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  if (lo !== null) out.price_min = lo; if (hi !== null) out.price_max = hi;
  const fu = str(raw.furnishing).toLowerCase(); if (FURNISHING.includes(fu)) out.furnishing = fu;
  if (Array.isArray(raw.amenities)) { const am = [...new Set(raw.amenities.map((a: unknown) => str(a).toLowerCase()).filter((a: string) => AMENITIES.includes(a)))]; if (am.length) out.amenities = am; }
  if (raw.has_tour === true) out.has_tour = true;
  const so = str(raw.sort).toLowerCase(); if (SORTS.includes(so) && so !== "recommended") out.sort = so;
  return out;
}

// Small models are unreliable with big numbers and sort words, so those two are also read from the text itself.
const UNITS: Record<string, number> = { k: 1e3, hazaar: 1e3, hazar: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, karod: 1e7 };
function priceFromText(text: string) {
  const t = text.toLowerCase().replace(/,/g, "").replace(/₹|rs\.?/g, " ");
  const re = /(\d+(?:\.\d+)?)\s*(k|hazaar|hazar|thousand|lakhs?|lacs?|crores?|cr|karod)\b/g;
  const out: { min?: number; max?: number } = {};
  let m;
  while ((m = re.exec(t))) {
    const v = Math.round(parseFloat(m[1]) * UNITS[m[2]]);
    const before = t.slice(Math.max(0, m.index - 14), m.index), after = t.slice(re.lastIndex, re.lastIndex + 12);
    if (/(above|over|more than|at least|min|se zyada|se jyada|se upar)\s*$/.test(before) || /^\s*(se zyada|se jyada|se upar|plus|\+)/.test(after)) out.min = v; else out.max = v;
  }
  return out;
}
function sortFromText(text: string) {
  const t = text.toLowerCase();
  if (/\b(sasta|sasti|saste|cheap|cheapest|lowest|affordable|low price|kam daam)\b/.test(t)) return "price_asc";
  if (/\b(mehenga|mehnga|mahanga|expensive|costliest|highest price|most expensive)\b/.test(t)) return "price_desc";
  if (/\b(newest|latest|naya|naye|new listings?)\b/.test(t)) return "newest";
  return null;
}

async function askModel(text: string, places: Place[]) {
  const acct = Deno.env.get("CF_ACCOUNT_ID"), token = Deno.env.get("CF_API_TOKEN");
  if (!acct || !token) throw new Error("AI secrets are not set");
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [{ role: "system", content: SYSTEM(places) }, { role: "user", content: text }],
      response_format: { type: "json_schema", json_schema: SCHEMA }, max_tokens: 300, temperature: 0,
    }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body || body.success === false) throw new Error("Workers AI error " + r.status);
  let ans = body.result?.response;
  if (typeof ans === "string") { const m = ans.match(/\{[\s\S]*\}/); ans = m ? JSON.parse(m[0]) : null; }
  return ans;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const apikey = req.headers.get("apikey") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!apikey) return json({ error: "Missing key" }, 401);

  let text = "";
  try { text = String((await req.json()).text ?? "").replace(/\s+/g, " ").trim(); } catch { return json({ error: "Send JSON like {\"text\":\"2BHK in Indiranagar\"}" }, 400); }
  if (!text) return json({ error: "Please type or say what you are looking for." }, 400);
  if (text.length > 300) return json({ error: "That is too long. Please keep it under 300 characters." }, 400);

  const key = text.toLowerCase();
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return json({ filters: hit.filters, source: "ai", cached: true });

  try {
    const places = await getPlaces(apikey);
    const filters: Record<string, unknown> = validate(await askModel(text, places), places);
    const pr = priceFromText(text);
    if (pr.min !== undefined || pr.max !== undefined) { delete filters.price_min; delete filters.price_max; if (pr.min !== undefined) filters.price_min = pr.min; if (pr.max !== undefined) filters.price_max = pr.max; }
    // Don't let the model invent details the person never said
    const low = text.toLowerCase(), deva = /[\u0900-\u097F]/.test(text);
    if (filters.locality && !deva && !low.includes(String(filters.locality).toLowerCase())) delete filters.locality;
    if (filters.bathrooms_min && !/bath|washroom|toilet|बाथ/.test(low)) delete filters.bathrooms_min;
    if (filters.property_type && !/flat|apartment|villa|house|plot|bungalow|independent|घर|फ्लैट|विला|प्लॉट|मकान/.test(low)) delete filters.property_type;
    const so = sortFromText(text); if (so) filters.sort = so; else delete filters.sort;
    cache.set(key, { exp: Date.now() + 86_400_000, filters });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return json({ filters, source: "ai", cached: false });
  } catch (e) {
    console.error("ai-search failed:", (e as Error).message);
    return json({ error: "AI search is unavailable right now." }, 503);   // the website falls back to its built-in parser
  }
});
