// Supabase Edge Function "write-description": a calm, honest ~80-word listing description from the details a seller entered.
// Cloudflare Workers AI (secrets CF_ACCOUNT_ID / CF_API_TOKEN live in Supabase). Logged-in users only, max 20 a day each.
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = Deno.env.get("CF_MODEL") || "@cf/meta/llama-3.1-8b-instruct-fast";
const DAILY = 20;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, n = 80) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY")!;
  if (!token) return json({ error: "Please log in first.", code: "login" }, 401);
  const { data, error } = await createClient(url, apikey, { auth: { persistSession: false } }).auth.getUser(token);
  if (error || !data.user) return json({ error: "Please log in again.", code: "login" }, 401);
  const uid = data.user.id;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const f = b.facts || {};
  const facts = Object.entries({
    "Listing for": f.listing_type === "rent" ? "rent" : "sale", "Property type": clean(f.property_type), Bedrooms: clean(f.bedrooms, 3), Bathrooms: clean(f.bathrooms, 3),
    "Area (sq ft)": clean(f.area_sqft, 8), City: clean(f.city), Locality: clean(f.locality), Furnishing: clean(f.furnishing), Floor: clean(f.floor_number, 4), "Total floors": clean(f.total_floors, 4),
    Parking: clean(f.parking_spots, 3), Amenities: Array.isArray(f.amenities) ? f.amenities.map((a: unknown) => clean(a, 30)).slice(0, 12).join(", ") : "",
  }).filter(([, v]) => v);
  if (facts.length < 3) return json({ error: "Please fill in a few details first (type, city, bedrooms)." }, 400);

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "description").gte("created_at", since);
  if ((count ?? 0) >= DAILY) return json({ error: `You have used your ${DAILY} AI descriptions for today. Please write this one yourself.`, code: "limit" }, 429);

  const acct = Deno.env.get("CF_ACCOUNT_ID"), cft = Deno.env.get("CF_API_TOKEN");
  try {
    if (!acct || !cft) throw new Error("secrets missing");
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${MODEL}`, {
      method: "POST", headers: { Authorization: `Bearer ${cft}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ max_tokens: 220, temperature: 0.4, messages: [
        { role: "system", content: "You write calm, honest property listing descriptions for an Indian home marketplace. Write ONE paragraph of between 75 and 90 words in plain text. Use ONLY the facts you are given: never invent views, nearby places, renovations, prices or amenities. No exclamation marks, no hype words like stunning or luxurious, no emojis. Write in a friendly, factual tone." },
        { role: "user", content: facts.map(([k, v]) => `${k}: ${v}`).join("\n") }] }),
    });
    const out = await r.json().catch(() => null);
    let text = String(out?.result?.response || "").replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, "");
    if (!r.ok || text.length < 30) throw new Error("Workers AI " + r.status);
    text = text.slice(0, 900);
    await admin.from("ai_usage").insert({ user_id: uid, kind: "description" });
    return json({ text });
  } catch (e) {
    console.error("write-description failed:", (e as Error).message);
    return json({ error: "The writing helper is busy right now. Please write the description yourself or try again later." }, 503);
  }
});
