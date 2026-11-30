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

const SYSTEM = (places: Place[]) => `You extract home-search filters from one request on an Indian property site. The request may be English, Hindi (Devanagari) or Hinglish.
Return ONLY a JSON object with EXACTLY these keys. Use null for every key the person did NOT clearly ask for. NEVER guess, never fill in defaults, never add a filter "to be helpful". When unsure, use null.
- listing_type: "rent" (kiraye pe, kiraya, rent, lease) or "sale" (khareedna, kharidna, buy, sale). null if they did not say.
- city, locality: spelling from this list of places we have: ${JSON.stringify(places.slice(0, 80))}. Bangalore = Bengaluru. null if no place is named.
- property_type: "apartment" (flat, apartment, penthouse, builder floor), "independent_house" (house, bungalow, kothi), "villa", "plot". The bare words "ghar", "home", "property" are NOT a type: use null.
- bedrooms_min: integer (2BHK = 2, studio = 0) or null.
- bathrooms_min: integer or null.
- price_min, price_max: rupees as plain numbers (50k / 50 hazaar = 50000, 80 lakh = 8000000, 1.5 crore = 15000000). "tak", "under", "within" = price_max. "above" = price_min. null if no price.
- furnishing: only if they said furnished / unfurnished / semi / khaali: "fully_furnished", "semi_furnished" or "unfurnished". Otherwise null.
- amenities: only amenities they named, from ${JSON.stringify(AMENITIES)}. Otherwise null.
- has_tour: true ONLY if they said tour / virtual / 360 / "andar se dekhna". Otherwise null.
- sort: "price_asc" (sasta, cheapest), "price_desc" (mehenga, most expensive), "newest" only if they said so. Otherwise null.

Examples (the person never said what is null):
"2BHK in Delhi for rent under 50k" -> {"listing_type":"rent","city":"Delhi","locality":null,"property_type":null,"bedrooms_min":2,"bathrooms_min":null,"price_min":null,"price_max":50000,"furnishing":null,"amenities":null,"has_tour":null,"sort":null}
"villa in Bangalore" -> {"listing_type":null,"city":"Bengaluru","locality":null,"property_type":"villa","bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":null,"amenities":null,"has_tour":null,"sort":null}
"sasta flat Mumbai mein" -> {"listing_type":null,"city":"Mumbai","locality":null,"property_type":"apartment","bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":null,"amenities":null,"has_tour":null,"sort":"price_asc"}
"3 bhk khareedna hai Bangalore, 4 crore tak" -> {"listing_type":"sale","city":"Bengaluru","locality":null,"property_type":null,"bedrooms_min":3,"bathrooms_min":null,"price_min":null,"price_max":40000000,"furnishing":null,"amenities":null,"has_tour":null,"sort":null}
"Indiranagar mein furnished flat kiraye pe" -> {"listing_type":"rent","city":"Bengaluru","locality":"Indiranagar","property_type":"apartment","bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":"fully_furnished","amenities":null,"has_tour":null,"sort":null}
"virtual tour wala ghar" -> {"listing_type":null,"city":null,"locality":null,"property_type":null,"bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":null,"amenities":null,"has_tour":true,"sort":null}
"flat with parking and gym in Pune" -> {"listing_type":null,"city":"Pune","locality":null,"property_type":"apartment","bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":null,"amenities":["parking","gym"],"has_tour":null,"sort":null}
"homes" -> {"listing_type":null,"city":null,"locality":null,"property_type":null,"bedrooms_min":null,"bathrooms_min":null,"price_min":null,"price_max":null,"furnishing":null,"amenities":null,"has_tour":null,"sort":null}
Output JSON only, no words.`;

const SCHEMA = { type: "object" };   // free-form object; every value is checked by validate() and grounded() below

// ---- check the model's answer against allowed values; drop anything unknown ----
function validate(raw: any, places: Place[]) {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return out;
  raw = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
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
  // plain numbers of 4+ digits ("50000", "50,000") count too
  const plain = /(?<![\d.])(\d{4,9})(?![\d.]*\s*(?:k|hazaar|hazar|thousand|lakh|lakhs|lac|lacs|crore|crores|cr|karod|sq|sqft))/g;
  const unitRe = re;
  while ((m = unitRe.exec(t))) {
    const v = Math.round(parseFloat(m[1]) * UNITS[m[2]]);
    const before = t.slice(Math.max(0, m.index - 14), m.index), after = t.slice(re.lastIndex, re.lastIndex + 12);
    if (/(above|over|more than|at least|min|se zyada|se jyada|se upar)\s*$/.test(before) || /^\s*(se zyada|se jyada|se upar|plus|\+)/.test(after)) out.min = v; else out.max = v;
  }
  if (out.min === undefined && out.max === undefined) {
    let pm;
    while ((pm = plain.exec(t))) {
      const v = parseInt(pm[1], 10), before = t.slice(Math.max(0, pm.index - 14), pm.index);
      if (/(above|over|more than|at least|min)\s*$/.test(before)) out.min = v; else out.max = v;
    }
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

// SAFETY CHECK after the AI answers: drop any filter whose words are not in what the person said.
function grounded(f: Record<string, unknown>, text: string) {
  const t = text.toLowerCase(), deva = /[\u0900-\u097F]/.test(text);
  const drop = (k: string) => delete f[k];
  if (f.listing_type === "rent" && !/rent|kiray|lease|किराय|किराए|लीज/.test(t)) drop("listing_type");
  if (f.listing_type === "sale" && !/buy|khareed|kharid|sale|purchase|bech|खरीद|बेच|बिक्री/.test(t)) drop("listing_type");
  if (f.city) { const c = String(f.city).toLowerCase(); const names = [c, ...Object.entries(CITY_ALIAS).filter(([, v]) => v.toLowerCase() === c).map(([k]) => k)]; if (!deva && !names.some((n) => t.includes(n))) drop("city"); }
  if (f.locality && !deva && !t.includes(String(f.locality).toLowerCase())) drop("locality");
  if (f.property_type) {
    const re: Record<string, RegExp> = { apartment: /flat|apartment|penthouse|builder floor|ghar|फ्लैट|अपार्टमेंट/, independent_house: /house|bungalow|kothi|makaan|ghar|घर|मकान|कोठी/, villa: /villa|विला/, plot: /plot|land|प्लॉट|जमीन/ };
    if (!re[String(f.property_type)] || !re[String(f.property_type)].test(t)) drop("property_type");
  }
  if (f.bedrooms_min !== undefined && !/bhk|bed|studio|\brk\b|कमरे|बेडरूम/.test(t)) drop("bedrooms_min");
  if (f.bathrooms_min !== undefined && !/bath|washroom|toilet|बाथ/.test(t)) drop("bathrooms_min");
  if (f.has_tour && !/tour|virtual|360|andar se dekh|अंदर से|टूर/.test(t)) drop("has_tour");
  if (f.furnishing) {
    const mentioned = /furnish|khaali|khali|empty|semi|फर्निश|खाली/.test(t);
    if (!mentioned) drop("furnishing");
    else if (f.furnishing === "unfurnished" && !/unfurnish|khaali|khali|empty|bare|खाली/.test(t)) drop("furnishing");
    else if (f.furnishing === "semi_furnished" && !/semi/.test(t)) drop("furnishing");
    else if (f.furnishing === "fully_furnished" && /unfurnish|khaali|khali|empty|खाली/.test(t) && !/(?<!un)furnished/.test(t)) drop("furnishing");
  }
  if (Array.isArray(f.amenities)) {
    const words: Record<string, RegExp> = { parking: /parking|gaadi|car park/, lift: /lift|elevator/, security: /security|guard/, cctv: /cctv|camera/, "power backup": /power|backup|inverter|generator/, gym: /gym/, "swimming pool": /pool|swimming/, balcony: /balcony|baalkani/, garden: /garden|bagicha|lawn/, clubhouse: /club/, "play area": /play|jhoola/, "pet friendly": /pet|dog|cat|kutta/ };
    const keep = (f.amenities as string[]).filter((a) => words[a] && words[a].test(t));
    if (keep.length) f.amenities = keep; else drop("amenities");
  }
  // (price and sort are read from the text itself, see priceFromText / sortFromText)
  return f;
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
    delete filters.price_min; delete filters.price_max;                                  // prices only come from the words typed
    if (pr.min !== undefined) filters.price_min = pr.min; if (pr.max !== undefined) filters.price_max = pr.max;
    grounded(filters, text);
    const so = sortFromText(text); if (so) filters.sort = so; else delete filters.sort;
    cache.set(key, { exp: Date.now() + 86_400_000, filters });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return json({ filters, source: "ai", cached: false });
  } catch (e) {
    console.error("ai-search failed:", (e as Error).message);
    return json({ error: "AI search is unavailable right now." }, 503);   // the website falls back to its built-in parser
  }
});
