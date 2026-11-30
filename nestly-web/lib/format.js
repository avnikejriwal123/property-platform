// Small helpers for showing prices, dates and labels.

// Escape text before putting it into an HTML/SVG string (only used for the floor-plan SVG).
export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Prices in Indian style: ₹45,000 · ₹95 lakh · ₹6.5 crore ----
const trimNum = (x) => String(Math.round(x * 100) / 100);
export function inr(n) {
  n = Number(n);
  if (n === null || !isFinite(n)) return "Not provided";
  if (n >= 1e7) return "₹" + trimNum(n / 1e7) + " crore";
  if (n >= 1e5) return "₹" + trimNum(n / 1e5) + " lakh";
  return "₹" + n.toLocaleString("en-IN");
}
export const priceText = (p) => inr(p.price) + (p.listing_type === "rent" ? "/month" : "");
// A "rent and sale" listing has price (rent) AND sale_price.
export const offerLabel = (p) => (p.sale_price != null ? "Rent & Buy" : p.listing_type === "rent" ? "For rent" : "For sale");

export const TYPE_LABEL = { apartment: "Apartment", independent_house: "Independent house", villa: "Villa", plot: "Plot" };
export const FURN_LABEL = { unfurnished: "Unfurnished", semi_furnished: "Semi-furnished", fully_furnished: "Fully furnished" };
export const AMENITIES = ["parking", "lift", "security", "cctv", "power backup", "gym", "swimming pool", "balcony", "garden", "clubhouse", "play area", "pet friendly"];

// ---- Dates / times in India time ----
export const fmtDateTime = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
export const fmtDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" }) : null);
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export function addDaysIST(days) {
  const d = new Date(todayIST() + "T12:00:00+05:30"); d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// ---- listing display helpers ----
export const availText = (p) => (!p.available_from || p.available_from <= todayIST() ? "Available now" : "Available from " + fmtDate(p.available_from));
export function shortDesc(p) { const t = (p.description || "").replace(/\s+/g, " ").trim(); return t.length > 130 ? t.slice(0, 127) + "…" : t; }
export const configText = (p) => (p.bedrooms === 0 ? "Studio" : p.bedrooms != null ? `${p.bedrooms} BHK` : null);
export function bedsBaths(p) {
  const bits = [];
  if (p.bedrooms === 0) bits.push("Studio"); else if (p.bedrooms != null) bits.push(`${p.bedrooms} bed`);
  if (p.bathrooms != null) bits.push(`${p.bathrooms} bath`);
  if (p.area_sqft) bits.push(`${Number(p.area_sqft).toLocaleString("en-IN")} sq ft`);
  return bits.join(" · ") || "Details not provided";
}
export const locationText = (p) => [p.address || p.locality, p.address ? "" : p.city].filter(Boolean).join(", ");
export const youtubeLink = (url) => (/^https:\/\//i.test(url || "") ? url : null);

// Turn an error into plain words. Network problems get a clear "offline" message.
export function friendlyError(err) {
  const m = (err && err.message) || String(err || "Something went wrong");
  if ((typeof navigator !== "undefined" && !navigator.onLine) || /failed to fetch|networkerror|load failed|network request/i.test(m)) {
    return "You appear to be offline or the connection failed. Nothing was saved. Please check your internet and retry.";
  }
  return m;
}

export const PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#dcd7cb"/><text x="300" y="210" font-size="26" text-anchor="middle" fill="#8a8575" font-family="sans-serif">No photo</text></svg>');

// ---- price helpers (estimates only) ----
// EMI for a home loan: 20% down payment, 8.5% a year, 20 years
export function emiMonthly(price) {
  const loan = Number(price) * 0.8, r = 0.085 / 12, n = 240;
  return Math.round((loan * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
}
export const perDay = (rent) => Math.round(Number(rent) / 30);
