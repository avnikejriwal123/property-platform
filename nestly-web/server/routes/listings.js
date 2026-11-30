// Public listing APIs: search, one property, photos, 360° tour, taken visit times, page views.
import { Router } from "../express-lite.js";
import { check, handle, getFeatures, ApiError, supabaseUrl, supabaseKey } from "../supabase.js";
import { myOwner } from "./me.js";

const r = Router();

// ---------- search ----------
const STOPWORDS = new Set(["in", "for", "at", "near", "the", "a", "an", "of", "to", "and", "with", "rent", "rental", "buy", "sale", "sell", "home", "homes", "flat", "flats", "property", "properties"]);
const TYPE_WORDS = { apartment: "apartment", apartments: "apartment", villa: "villa", villas: "villa", plot: "plot", plots: "plot", house: "independent_house", houses: "independent_house" };
const clean = (s) => String(s || "").replace(/[,()%*\\]/g, "").trim();

// "2BHK in Indiranagar" -> { bedrooms: 2, words: ["indiranagar"] }
function parseKeyword(text) {
  let rest = String(text || "").trim(), bedrooms = null, type = null;
  const m = rest.match(/(\d+)\s*-?\s*bhk/i);
  if (m) { bedrooms = parseInt(m[1], 10); rest = rest.replace(m[0], " "); }
  else if (/\bstudio(s)?\b/i.test(rest)) { bedrooms = 0; rest = rest.replace(/\bstudio(s)?\b/i, " "); }
  const words = [];
  rest.toLowerCase().split(/\s+/).forEach((w) => {
    w = clean(w);
    if (!w || STOPWORDS.has(w)) return;
    if (TYPE_WORDS[w]) { type = TYPE_WORDS[w]; return; }
    words.push(w);
  });
  return { bedrooms, type, words };
}
const numOrNull = (v) => (v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
function effectivePrice(p, mode) { return mode === "sale" && p.listing_type === "rent" && p.sale_price != null ? Number(p.sale_price) : Number(p.price); }

// GET /api/properties?type=rent&q=2BHK+in+Indiranagar&bedrooms=2&sort=price_asc ...
r.get("/properties", handle(async (req, res) => {
  const f = req.query, feat = await getFeatures();
  let q = req.sb.from("properties_feed").select("*");
  const mode = f.type === "rent" || f.type === "sale" ? f.type : "";
  if (mode === "rent") q = q.eq("listing_type", "rent");
  if (mode === "sale") q = feat.stage1 ? q.or("listing_type.eq.sale,sale_price.not.is.null") : q.eq("listing_type", "sale");
  const kw = parseKeyword(f.q);
  if (!f.bedrooms && kw.bedrooms !== null) q = q.eq("bedrooms", kw.bedrooms);          // the dropdown wins over the keyword
  kw.words.forEach((w) => { q = q.or(`city.ilike.%${w}%,locality.ilike.%${w}%,title.ilike.%${w}%`); });
  const propType = f.property_type || kw.type;
  if (propType) q = q.eq("property_type", propType);
  if (f.category && feat.stage1) q = q.eq("category", f.category);
  if (f.city) { const c = clean(f.city); if (c) q = q.ilike("city", `%${c}%`); }
  if (f.locality) { const l = clean(f.locality); if (l) q = q.ilike("locality", `%${l}%`); }
  if (f.location) { const l = clean(f.location); if (l) q = q.or(`city.ilike.%${l}%,locality.ilike.%${l}%`); }
  const lo = numOrNull(f.price_min), hi = numOrNull(f.price_max);
  if (mode === "sale" && feat.stage1 && (lo !== null || hi !== null)) {
    const part = (col) => [lo !== null ? `${col}.gte.${lo}` : "", hi !== null ? `${col}.lte.${hi}` : ""].filter(Boolean).join(",");
    q = q.or(`and(listing_type.eq.sale,${part("price")}),and(listing_type.eq.rent,${part("sale_price")})`);
  } else { if (lo !== null) q = q.gte("price", lo); if (hi !== null) q = q.lte("price", hi); }
  if (f.bedrooms === "studio") q = q.eq("bedrooms", 0);
  else if (numOrNull(f.bedrooms) !== null) q = f.bedrooms === "4" ? q.gte("bedrooms", 4) : q.eq("bedrooms", Number(f.bedrooms));
  if (numOrNull(f.bathrooms) !== null) q = q.gte("bathrooms", Number(f.bathrooms));
  if (numOrNull(f.area_min) !== null) q = q.gte("area_sqft", Number(f.area_min));
  if (f.furnishing) q = q.eq("furnishing", f.furnishing);
  const amenities = String(f.amenities || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (amenities.length) q = q.contains("amenities", amenities);                         // must have ALL selected
  if (f.available_by) q = q.lte("available_from", f.available_by);
  if (f.verified && feat.stage1) q = q.eq("verification_status", "verified");
  if (f.has_tour && feat.tours) q = q.eq("has_tour", true);
  const rows = check(await q.order("created_at", { ascending: false }).limit(300)) || [];
  if (f.sort === "price_asc") rows.sort((a, b) => effectivePrice(a, mode) - effectivePrice(b, mode));
  else if (f.sort === "price_desc") rows.sort((a, b) => effectivePrice(b, mode) - effectivePrice(a, mode));
  else if (f.sort === "popular") rows.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
  else if (f.sort === "area_desc") rows.sort((a, b) => Number(b.area_sqft || 0) - Number(a.area_sqft || 0));
  else if (f.sort !== "newest") {
    // Recommended (the default): featured listings first (rank 1, 2, 3...), then the rest newest first.
    // Array.sort is stable, so the "newest first" order is kept inside each group.
    const rank = (p) => (p.featured_rank == null ? 1e6 : Number(p.featured_rank));
    rows.sort((a, b) => rank(a) - rank(b));
  }
  res.json(rows);
}));

// GET /api/places -> [{ city, locality }] for the search bar and the Filters panel (published homes only)
r.get("/places", handle(async (req, res) => {
  const rows = check(await req.sb.from("properties_feed").select("city, locality").limit(500)) || [];
  const seen = new Set(), out = [];
  rows.forEach((x) => { const k = x.city + "|" + (x.locality || ""); if (x.city && !seen.has(k)) { seen.add(k); out.push({ city: x.city, locality: x.locality || null }); } });
  res.json(out);
}));

// GET /api/properties/by-ids?ids=a,b,c   (favourites + compare)
r.get("/properties/by-ids", handle(async (req, res) => {
  const ids = String(req.query.ids || "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 100);
  if (!ids.length) return res.json([]);
  res.json(check(await req.sb.from("properties_feed").select("*").in("id", ids)) || []);
}));

// GET /api/properties/photos?ids=a,b,c -> { "<id>": [first 4 photo urls], ... }   (swipeable photos on listing cards)
r.get("/properties/photos", handle(async (req, res) => {
  const ids = String(req.query.ids || "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 60);
  if (!ids.length) return res.json({});
  const rows = check(await req.sb.from("property_images").select("property_id, image_url, sort_order").in("property_id", ids).order("sort_order")) || [];
  const out = {};
  rows.forEach((x) => { (out[x.property_id] = out[x.property_id] || []).length < 4 && out[x.property_id].push(x.image_url); });
  res.json(out);
}));

// GET /api/properties/:id  -> { listing, status, isMine }
// Public listings come from the view. A seller can also open their own draft.
r.get("/properties/:id", handle(async (req, res) => {
  const id = req.params.id;
  const pub = check(await req.sb.from("properties_feed").select("*").eq("id", id).maybeSingle());
  if (pub) {
    const owner = req.user ? await myOwner(req) : null;
    return res.json({ listing: pub, status: "published", isMine: false, ownedByMe: !!(owner && owner.id === pub.owner_id) });
  }
  if (req.user) {
    const owner = await myOwner(req);
    if (owner) {
      const mine = check(await req.sb.from("properties").select("*").eq("id", id).eq("owner_id", owner.id).maybeSingle());
      if (mine) return res.json({ listing: { ...mine, owner_name: owner.name }, status: mine.status, isMine: true });
    }
  }
  throw new ApiError(404, "Property not found. It may have been unpublished.");
}));

r.get("/properties/:id/images", handle(async (req, res) => {
  res.json(check(await req.sb.from("property_images").select("*").eq("property_id", req.params.id).order("sort_order")) || []);
}));

// Virtual-tour scenes (real photos, partial or full 360). [] when the table or the listing has none.
r.get("/properties/:id/scenes", handle(async (req, res) => {
  if (!(await getFeatures()).tours) return res.json([]);
  res.json(check(await req.sb.from("tour_scenes").select("*").eq("property_id", req.params.id).order("sort_order")) || []);
}));

r.get("/properties/:id/panoramas", handle(async (req, res) => {
  if (!(await getFeatures()).panoramas) return res.json([]);                          // table not created yet
  res.json(check(await req.sb.from("property_panoramas").select("*").eq("property_id", req.params.id).order("sort_order")) || []);
}));

// Times already taken for visits (no visitor details are returned).
r.get("/properties/:id/booked-slots", handle(async (req, res) => {
  const rows = check(await req.sb.rpc("get_booked_slots", { p_property_id: req.params.id })) || [];
  res.json(rows.map((x) => x.requested_time));
}));

// Adds 1 to the view count (for "Most popular"). Never fails loudly.
r.post("/properties/:id/view", handle(async (req, res) => {
  if ((await getFeatures()).stage1) await req.sb.rpc("record_view", { p_property_id: req.params.id });
  res.json({ ok: true });
}));

// POST /api/ai-search { text }  -> { filters, source }
// Passes the words to the Supabase Edge Function "ai-search" (which talks to Cloudflare Workers AI).
// Only the publishable key is used. Any failure answers 503 so the website falls back to its built-in parser.
r.post("/ai-search", handle(async (req, res) => {
  const text = String((req.body && req.body.text) || "").replace(/\s+/g, " ").trim();
  if (!text) throw new ApiError(400, "Please type or say what you are looking for.");
  if (text.length > 300) throw new ApiError(400, "That is too long. Please keep it under 300 characters.");
  let out = null;
  try {
    const r2 = await fetch(`${supabaseUrl()}/functions/v1/ai-search`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: supabaseKey(), Authorization: `Bearer ${supabaseKey()}` },
      body: JSON.stringify({ text }), signal: AbortSignal.timeout(12000),
    });
    out = r2.ok ? await r2.json() : null;
  } catch { out = null; }
  if (!out || !out.filters) throw new ApiError(503, "AI search is unavailable right now.");
  res.json({ filters: out.filters, source: "ai" });
}));

// POST /api/search-events { text, filters, source: "voice"|"text", count }  (analytics; never fails loudly)
r.post("/search-events", handle(async (req, res) => {
  const b = req.body || {};
  const text = String(b.text || "").trim().slice(0, 300);
  if (text && (b.source === "voice" || b.source === "text")) {
    const filters = b.filters && typeof b.filters === "object" ? b.filters : {};
    await req.sb.from("search_events").insert({
      user_id: req.user ? req.user.id : null, query_text: text, parsed_filters: filters, source: b.source,
      result_count: Number.isInteger(b.count) && b.count >= 0 ? b.count : null,
    });                                                                                  // errors are ignored on purpose
  }
  res.json({ ok: true });
}));

// GET /api/properties/:id/renders -> saved AI concepts for this home (public; used for instant results and as a fallback)
r.get("/properties/:id/renders", handle(async (req, res) => {
  res.json(check(await req.sb.from("style_renders").select("room, style, wall_colour, custom_prompt, image_url, created_at").eq("property_id", req.params.id).order("created_at", { ascending: false }).limit(200)) || []);
}));

// POST /api/visualize { property_id, room, style, wall_colour?, custom_prompt? }  (login required)
// Forwards to the Edge Function "visualize-room" with the user's own login token; the function checks it again.
r.post("/visualize", handle(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Please log in to use the visualizer.", "login");
  let r2, out = null;
  try {
    r2 = await fetch(`${supabaseUrl()}/functions/v1/visualize-room`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: supabaseKey(), Authorization: `Bearer ${req.token}` },
      body: JSON.stringify(req.body || {}), signal: AbortSignal.timeout(120000),
    });
    out = await r2.json().catch(() => null);
  } catch { out = null; }
  if (!out) return res.status(503).json({ error: "The designer is busy right now. Please try again in a moment.", code: "busy" });
  res.status(r2.status).json(out);
}));

export default r;
