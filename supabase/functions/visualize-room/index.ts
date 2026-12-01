// Supabase Edge Function "visualize-room": AI interior concept for a showcase home's room photo.
// Flow: check login -> reuse an already-saved render if one exists -> check the daily limit -> Cloudflare Workers AI
// (FLUX.2 klein, room photo as input_image_0) -> save to the "style-renders" bucket + style_renders table.
// Secrets (Supabase, never in the app): CF_ACCOUNT_ID, CF_API_TOKEN, optional PREGEN_KEY (only for our own pre-generation script).
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are provided by Supabase inside the function. The service key never leaves
// this function: it is only used to save the picture and count each person's renders (the app itself cannot write those tables).
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
const DAILY_LIMIT = 200;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-pregen-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const ROOMS = ["living", "bedroom", "kitchen"];
const STYLES: Record<string, string> = {
  premium: "MODERN LUXURY premium interior: polished white and grey marble surfaces, a sleek low-profile sofa in neutral beige and greige, a minimal glass and brushed-brass coffee table, warm recessed cove lighting and a designer pendant lamp, soft neutral tones, clean contemporary lines. Contemporary and sophisticated, NOT traditional, no carved wood, no ornate brass, no heavy patterned fabrics",
  minimal: "MINIMALIST interior: very few pieces, a simple low sofa or bed in off-white, one slim light-wood table, bare uncluttered surfaces, plenty of empty floor, a palette of white, cream and pale grey, soft diffuse light, one small green plant. Calm, airy and sparse",
  boho: "BOHEMIAN interior: layered jute and kilim rugs, rattan and cane furniture, macrame wall hangings, many leafy plants in woven baskets, patterned cushions in terracotta, mustard and olive, warm earthy textiles, string or woven pendant lights",
  traditional_indian: "TRADITIONAL INDIAN interior: carved teak and rosewood furniture, a jhoola-style wooden seat or divan with bolsters, polished brass lamps and urli bowls, handloom textiles and ikat or block-print cushions in deep red, mustard and indigo, a woven dhurrie rug, warm amber lighting",
  scandinavian: "SCANDINAVIAN interior: pale oak and birch furniture, white and soft grey palette, chunky wool throws and sheepskin, simple functional furniture with slim legs, a round white pendant lamp, a few green plants, bright and cosy hygge feel",
  modern_luxury: "OPULENT MODERN LUXURY interior: deep emerald or navy velvet furniture, black marble with gold veining, gold metal accents, a large statement chandelier, glossy lacquer finishes, mirrored details, dramatic warm lighting, designer pieces",
};
const COLOURS: Record<string, string> = {
  warm_white: "warm white (hex #F3ECE0)", sage_green: "soft sage green (hex #A9BFA3)", terracotta: "terracotta orange-brown (hex #C2714F)",
  powder_blue: "powder blue (hex #B8CFE0)", dusty_pink: "dusty pink (hex #D9AEB0)", charcoal: "deep charcoal grey (hex #3B3F42)",
};

function buildPrompt(mode: string, style: string, colour: string | null, custom: string | null) {
  const keep = "IMPORTANT: this is the same room. Keep the exact room layout, camera angle, perspective, window and door positions and sizes, ceiling height and room proportions identical to the photo. Do not add or remove windows or doors.";
  const rules = mode === "rent"
    ? "Renter-friendly: ONLY change movable items (furniture, rugs, curtains, plants, lamps, decor). Keep the walls, wall colour, floor, ceiling and built-in fixtures exactly as in the photo."
    : "Keep the original floor and ceiling. Keep the walls where they are.";
  const paint = mode === "sale" && colour ? ` Repaint ALL visible walls in exactly ${COLOURS[colour]}: a flat, even, clearly visible wall colour that matches this colour precisely.` : (mode === "sale" ? " Keep the original wall colour." : "");
  const wish = custom ? ` Extra wish from the home buyer: "${custom}".${mode === "rent" ? " Ignore any part of this wish that would change walls or floors." : ""}` : "";
  return `Photorealistic interior photograph of this same room, redecorated in this style: ${STYLES[style]}. ${keep} ${rules}${paint}${wish} Bright natural daylight, realistic materials and shadows, an Indian home, no people, no text, no watermark.`;
}

// width/height of a JPEG (to give the AI a matching output shape)
function jpegSize(b: Uint8Array): [number, number] {
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += 2 + len;
  }
  return [4, 3];
}
const b64ToBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sniff = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b[0] === 0xff ? "image/jpeg" : "image/webp");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!, admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // ---- who is asking? (logged-in users only; our own pre-generation script uses PREGEN_KEY) ----
  const pregen = Deno.env.get("PREGEN_KEY"), isPregen = !!pregen && req.headers.get("x-pregen-key") === pregen;
  let userId: string | null = null;
  if (!isPregen) {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY")!;
    if (!token) return json({ error: "Please log in to use the visualizer.", code: "login" }, 401);
    const { data, error } = await createClient(url, apikey, { auth: { persistSession: false } }).auth.getUser(token);
    if (error || !data.user) return json({ error: "Please log in again to use the visualizer.", code: "login" }, 401);
    userId = data.user.id;
  }

  // ---- check the request ----
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const room = String(b.room || ""), style = String(b.style || "");
  const colourIn = b.wall_colour ? String(b.wall_colour) : null;
  const custom = b.custom_prompt ? String(b.custom_prompt).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) || null : null;
  if (!/^[0-9a-f-]{36}$/i.test(String(b.property_id || "")) || !ROOMS.includes(room) || !STYLES[style] || (colourIn && !COLOURS[colourIn])) return json({ error: "Please pick a room and a style." }, 400);
  if (String(b.custom_prompt || "").length > 150) return json({ error: "Please keep your wish under 150 characters." }, 400);

  // read the listing through the public view (published homes only), like the website does
  const pub = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  const { data: prop } = await pub.from("properties_feed").select("id, listing_type, featured_rank").eq("id", b.property_id).maybeSingle();
  if (!prop || prop.featured_rank == null) return json({ error: "The visualizer is available on our featured homes." }, 404);
  const mode = prop.listing_type === "rent" ? "rent" : "sale";
  const colour = mode === "sale" ? colourIn : null;          // renters never repaint walls

  const find = () => {
    let q = admin.from("style_renders").select("id, image_url, created_at").eq("property_id", prop.id).eq("room", room).eq("style", style);
    q = colour ? q.eq("wall_colour", colour) : q.is("wall_colour", null);
    q = custom ? q.eq("custom_prompt", custom) : q.is("custom_prompt", null);
    return q.maybeSingle();
  };
  const fallback = async () => { const { data } = await admin.from("style_renders").select("image_url").eq("property_id", prop.id).eq("room", room).order("created_at", { ascending: false }).limit(1); return data && data[0] ? data[0].image_url : null; };

  // ---- 1. already made? reuse (instant, free). Our own script can force a re-make of a render we rejected ----
  const hit = (await find()).data;
  if (hit && isPregen && b.force === true) await admin.from("style_renders").delete().eq("id", hit.id);
  if (hit && !(isPregen && b.force === true)) return json({ image_url: hit.image_url, cached: true, mode });

  // ---- 2. daily limit ----
  if (userId) {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await admin.from("style_renders").select("id", { count: "exact", head: true }).eq("created_by", userId).gte("created_at", since);
    if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `You have used your ${DAILY_LIMIT} new designs for today. Come back tomorrow, or try a style we've already made.`, code: "limit", fallback_url: await fallback() }, 429);
  }

  try {
    // ---- 3. the small source photo (the model only accepts images under 512x512) ----
    const src = await fetch(`${url}/storage/v1/object/public/style-renders/_src/${prop.id}/${room}.jpg`);
    if (!src.ok) return json({ error: "That room isn't available for the visualizer." }, 404);
    const srcBytes = new Uint8Array(await src.arrayBuffer());
    const [sw, sh] = jpegSize(srcBytes), long = 1024, k = long / Math.max(sw, sh);
    const width = Math.max(256, Math.round((sw * k) / 16) * 16), height = Math.max(256, Math.round((sh * k) / 16) * 16);

    // ---- 4. Cloudflare Workers AI ----
    const acct = Deno.env.get("CF_ACCOUNT_ID"), token = Deno.env.get("CF_API_TOKEN");
    if (!acct || !token) throw new Error("AI secrets are not set");
    const form = new FormData();
    form.append("prompt", buildPrompt(mode, style, colour, custom));
    form.append("input_image_0", new Blob([srcBytes], { type: "image/jpeg" }), "room.jpg");
    form.append("width", String(width)); form.append("height", String(height));
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${MODEL}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(110_000) });
    const out = await r.json().catch(() => null);
    const imgB64 = out?.result?.image;
    if (!r.ok || !imgB64) throw new Error("Workers AI " + r.status + " " + JSON.stringify(out?.errors || "").slice(0, 200));
    const bytes = b64ToBytes(imgB64);

    // ---- 5. save: <property_id>/<room>/<style>-<colour>.jpg ----
    let tag = colour || "none";
    if (custom) { const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(custom)); tag += "-c" + [...new Uint8Array(h)].slice(0, 4).map((x) => x.toString(16).padStart(2, "0")).join(""); }
    const path = `${prop.id}/${room}/${style}-${tag}.jpg`;
    const up = await admin.storage.from("style-renders").upload(path, bytes, { contentType: sniff(bytes), upsert: true });
    if (up.error) throw new Error("upload: " + up.error.message);
    const image_url = `${url}/storage/v1/object/public/style-renders/${path}`;
    const ins = await admin.from("style_renders").insert({ property_id: prop.id, room, style, wall_colour: colour, custom_prompt: custom, mode, image_url, created_by: userId });
    if (ins.error && ins.error.code !== "23505") throw new Error("save: " + ins.error.message);
    return json({ image_url, cached: false, mode });
  } catch (e) {
    console.error("visualize-room failed:", (e as Error).message);
    return json({ error: "The designer is busy or today's free limit is used up.", code: "busy", fallback_url: await fallback() }, 503);
  }
});
