// The ONE place that turns typed search text into filters.
// Part 2 will replace parseSearch() with an AI + voice version. Keep the same input/output shape:
//
//   parseSearch("2BHK rent Bangalore under 50k", places)
//     -> { filters: { type: "rent", bedrooms: "2", city: "Bengaluru", price_max: 50000 }, rest: "" }
//
//   places = [{ city: "Bengaluru", locality: "Indiranagar" }, ...]   (from GET /api/places)
//   rest   = words we did not understand (they are searched as plain text in titles/places)

const CITY_ALIASES = {
  bangalore: "Bengaluru", bengaluru: "Bengaluru", blr: "Bengaluru", bombay: "Mumbai", madras: "Chennai",
  gurgaon: "Gurugram", "new delhi": "Delhi", calcutta: "Kolkata", cochin: "Kochi",
};
const STOP = new Set(["in", "at", "near", "for", "a", "an", "the", "of", "with", "to", "and", "home", "homes", "house", "property", "properties", "under", "below", "above", "over", "than", "less", "more", "upto", "up", "around", "budget", "price", "me", "show", "find", "looking", "want", "need", "please", "my", "mein", "mei", "pe", "tak", "hai", "ka", "ki", "ke", "bhk", "bed", "beds", "bedroom", "bedrooms", "bath", "baths", "bathroom", "bathrooms"]);
const UNIT = { k: 1e3, hazaar: 1e3, hazar: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, crs: 1e7 };

// "50k" "1.5 crore" "80 lakh" "₹25,000" "1,60,00,000" -> rupees (or null)
export function parseMoney(text) {
  const m = String(text || "").toLowerCase().replace(/₹|rs\.?|inr/g, " ").replace(/,/g, "").trim().match(/^(\d+(?:\.\d+)?)\s*([a-z]*)$/);
  if (!m) return null;
  const mult = m[2] ? UNIT[m[2]] : 1;
  return mult ? Math.round(parseFloat(m[1]) * mult) : null;
}

export function parseSearch(text, places = []) {
  const f = {};
  let s = " " + String(text || "").toLowerCase().replace(/\s+/g, " ").trim() + " ";
  const take = (re, fn) => { const m = s.match(re); if (m) { s = s.replace(re, " "); fn(m); return true; } return false; };

  // ---- price ----  number + optional unit, e.g. "50k", "1.5 crore", "80 lakh", "₹25,000"
  const NOT_ROOMS = "(?!\\s*-?\\s*(?:bhk|bed|bath))";
  const AMT = "₹?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|hazaar|hazar|thousand|lakhs?|lacs?|l|crores?|crs?|cr)?\\b" + NOT_ROOMS;
  const AMT_UNIT = "₹?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|hazaar|hazar|thousand|lakhs?|lacs?|crores?|crs?|cr)\\b";
  // a plain number without a unit only counts as money when it is 1000 or more ("under 50000")
  const amt = (m) => { const v = parseMoney((m[1] + (m[2] || "")).replace(/,/g, "")); return v && (m[2] || v >= 1000) ? v : null; };
  take(new RegExp(`\\bbetween\\s+${AMT}\\s+(?:and|to|-)\\s+${AMT}`), (m) => {
    // unit on the first number may be missing: "between 50 and 80 lakh"
    const hi = parseMoney(m[3].replace(/,/g, "") + (m[4] || "")), lo = parseMoney(m[1].replace(/,/g, "") + (m[2] || m[4] || ""));
    if (lo && hi) { f.price_min = Math.min(lo, hi); f.price_max = Math.max(lo, hi); }
  });
  take(new RegExp(`\\b(?:under|below|upto|up to|less than|max|within|budget(?: of)?)\\s*${AMT}`), (m) => { const v = amt(m); if (v) f.price_max = v; });
  take(new RegExp(`\\b(?:above|over|more than|min|at least|from)\\s*${AMT}`), (m) => { const v = amt(m); if (v) f.price_min = v; });
  // bare amounts that carry a unit ("80 lakh", "50k") count as a budget
  if (f.price_max === undefined && f.price_min === undefined) {
    take(new RegExp(AMT_UNIT), (m) => { const v = amt(m); if (v) f.price_max = v; });
  }

  // ---- bedrooms / bathrooms ----
  take(/\b(\d+)\s*-?\s*(?:bhk|bed(?:room)?s?)\b/, (m) => { const n = parseInt(m[1], 10); f.bedrooms = n >= 4 ? "4" : String(n); });
  if (f.bedrooms === undefined) take(/\bstudio(?:s)?\b/, () => { f.bedrooms = "studio"; });
  take(/\b(\d+)\s*-?\s*bath(?:room)?s?\b/, (m) => { f.bathrooms = String(Math.min(parseInt(m[1], 10), 3)); });

  // ---- rent or buy ----
  if (take(/\b(?:for rent|to rent|on rent|kiraye pe|kiraye|kiraya|rentals?|renting|rent|lease)\b/, () => {})) f.type = "rent";
  else if (take(/\b(?:for sale|to buy|buying|buy|khareedna|kharidna|purchase|for purchase|sale)\b/, () => {})) f.type = "sale";

  // ---- sort words ----
  if (take(/\b(?:sasta|sasti|cheapest|cheap|lowest price)\b/, () => {})) f.sort = "price_asc";
  else if (take(/\b(?:mehenga|mehnga|most expensive|expensive)\b/, () => {})) f.sort = "price_desc";
  else if (take(/\b(?:newest|latest)\b/, () => {})) f.sort = "newest";

  // ---- furnishing, type, tour ----
  if (take(/\b(?:semi[\s-]?furnished)\b/, () => {})) f.furnishing = "semi_furnished";
  else if (take(/\b(?:unfurnished)\b/, () => {})) f.furnishing = "unfurnished";
  else if (take(/\b(?:fully[\s-]?furnished|furnished)\b/, () => {})) f.furnishing = "fully_furnished";
  if (take(/\bvillas?\b/, () => {})) f.property_type = "villa";
  else if (take(/\b(?:flats?|apartments?)\b/, () => {})) f.property_type = "apartment";
  else if (take(/\b(?:independent houses?|houses?)\b/, () => {})) f.property_type = "independent_house";
  else if (take(/\bplots?\b/, () => {})) f.property_type = "plot";
  take(/\b(?:virtual tours?|3d tours?|360|with tour|tour)\b/, () => { f.has_tour = "1"; });

  // ---- places: city aliases, known cities, then known localities (longest name first) ----
  const cities = [...new Set(places.map((p) => p.city).filter(Boolean))];
  for (const [alias, city] of Object.entries(CITY_ALIASES)) if (take(new RegExp(`\\b${alias}\\b`), () => { f.city = city; })) break;
  if (!f.city) for (const c of cities.sort((a, b) => b.length - a.length)) if (take(new RegExp(`\\b${c.toLowerCase()}\\b`), () => { f.city = c; })) break;
  const locs = [...new Set(places.map((p) => p.locality).filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const l of locs) if (take(new RegExp(`\\b${l.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`), () => { f.locality = l; })) {
    if (!f.city) { const hit = places.find((p) => p.locality === l); if (hit) f.city = hit.city; }
    break;
  }

  // a budget with no "rent"/"buy" tells us which one: small amounts are monthly rents
  if (!f.type && (f.price_max || f.price_min)) f.type = (f.price_max || f.price_min) < 500000 ? "rent" : "sale";

  const rest = s.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}-]/gu, "")).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w)).join(" ");
  return { filters: f, rest };
}
