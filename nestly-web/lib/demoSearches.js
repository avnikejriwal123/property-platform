// The 4 "Try saying…" sentences, with their filters stored by hand.
// They give the same results instantly (no AI call), so the demo works even if the AI is slow or its free limit is used up.
// Spoken versions that roughly match (capitals, punctuation, "50,000" / "50000" / "50 hazaar" / "50k") use these too.
export const DEMO_SEARCHES = [
  { text: "Indiranagar mein 2BHK furnished flat, 50 hazaar tak, kiraye pe",
    filters: { type: "rent", city: "Bengaluru", locality: "Indiranagar", property_type: "apartment", bedrooms: "2", furnishing: "fully_furnished", price_max: 50000 } },
  { text: "2BHK flat for rent in Bangalore under 50,000",
    filters: { type: "rent", city: "Bengaluru", property_type: "apartment", bedrooms: "2", price_max: 50000 } },
  { text: "Virtual tour wale ghar, 5 crore tak khareedna hai",
    filters: { type: "sale", has_tour: "1", price_max: 50000000 } },
  { text: "Delhi mein ghar kiraye pe, 1.5 lakh tak",
    filters: { type: "rent", city: "Delhi", price_max: 150000 } },
];

const UNIT = { k: 1e3, hazaar: 1e3, hazar: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };
const SYN = { kiraye: "rent", kiraya: "rent", rental: "rent", rent: "rent", khareedna: "buy", kharidna: "buy", buy: "buy", bangalore: "bengaluru", bengaluru: "bengaluru", ghar: "home", home: "home", homes: "home", house: "home", flat: "flat", apartment: "flat", wale: "tour", wala: "tour", tour: "tour", virtual: "virtual" };
const DROP = new Set(["in", "for", "to", "the", "a", "an", "under", "upto", "within", "below", "mein", "me", "pe", "par", "tak", "hai", "hain", "ka", "ki", "ke", "se", "i", "want", "need", "looking", "show", "find", "please", "of", "rs", "inr", "rupees", "₹", "max", "budget", "wale", "wala"]);

const SOFT = new Set(["flat", "home", "homes", "house"]);

// words -> a set of comparable tokens ("50 hazaar" = "50,000" = "50k" -> "50000")
function tokens(text) {
  let t = String(text || "").toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/[₹]/g, " ");
  t = t.replace(/(\d+(?:\.\d+)?)\s*(k|hazaar|hazar|thousand|lakhs?|lac|crores?|cr)\b/g, (_, n, u) => " " + Math.round(parseFloat(n) * UNIT[u]) + " ");
  t = t.replace(/(\d+)\s*-?\s*bhk/g, " $1bhk ");
  return new Set(t.split(/[^a-z0-9]+/).filter((w) => w && !DROP.has(w)).map((w) => SYN[w] || w));
}
const DEMO_TOKENS = DEMO_SEARCHES.map((d) => tokens(d.text));

// Returns { filters } when the text is (nearly) one of the 4 sentences, otherwise null
export function matchDemo(text) {
  const a = tokens(text);
  if (a.size < 3) return null;
  let best = null, bestScore = 0;
  DEMO_TOKENS.forEach((b, i) => {
    const hit = [...a].filter((w) => b.has(w)).length, score = hit / (a.size + b.size - hit);   // Jaccard similarity
    // any word that differs must be a harmless one: a missing "furnished", price or place means a different search
    const diff = [...a].filter((w) => !b.has(w)).concat([...b].filter((w) => !a.has(w)));
    if (diff.every((w) => SOFT.has(w)) && score > bestScore) { bestScore = score; best = i; }
  });
  return bestScore >= 0.6 ? { filters: { ...DEMO_SEARCHES[best].filters } } : null;
}
