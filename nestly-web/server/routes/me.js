// Logged-in user APIs: profile, favourites, enquiries, visit bookings.
import { Router } from "../express-lite.js";
import { check, handle, requireUser, ApiError, getFeatures } from "../supabase.js";

const r = Router();

// ---------- profile helpers (visitors = buyer side, owners = seller side) ----------
const defaultName = (u) => (u.user_metadata && u.user_metadata.name) || (u.email || "User").split("@")[0];
export async function myVisitor(req) {
  if (!req.user) return null;
  return check(await req.sb.from("visitors").select("*").eq("user_id", req.user.id).maybeSingle());
}
export async function myOwner(req) {
  if (!req.user) return null;
  if (req._owner !== undefined) return req._owner;
  req._owner = check(await req.sb.from("owners").select("*").eq("user_id", req.user.id).maybeSingle());
  return req._owner;
}
// Create the profile row the first time it is needed.
export async function ensureVisitor(req) {
  const u = requireUser(req);
  return (await myVisitor(req)) ||
    check(await req.sb.from("visitors").insert({ user_id: u.id, name: defaultName(u), email: u.email }).select().single());
}
export async function ensureOwner(req) {
  const u = requireUser(req);
  const existing = await myOwner(req);
  if (existing) return existing;
  req._owner = check(await req.sb.from("owners").insert({ user_id: u.id, name: defaultName(u), email: u.email }).select().single());
  return req._owner;
}

// GET /api/me -> { user, visitor, owner }
r.get("/me", handle(async (req, res) => {
  const u = requireUser(req);
  res.json({ user: { id: u.id, email: u.email, name: defaultName(u) }, visitor: await myVisitor(req), owner: await myOwner(req) });
}));
r.post("/me/visitor", handle(async (req, res) => res.json(await ensureVisitor(req))));
r.post("/me/owner", handle(async (req, res) => res.json(await ensureOwner(req))));

// PATCH /api/me { name, phone } -> updates both profiles
r.patch("/me", handle(async (req, res) => {
  requireUser(req);
  const name = String(req.body.name || "").trim(), phone = String(req.body.phone || "").trim() || null;
  if (!name || name.length > 120) throw new ApiError(400, "Please enter your name (up to 120 characters).");
  const patch = { name, phone };
  let visitor = await myVisitor(req), owner = await myOwner(req);
  if (!visitor && !owner) visitor = await ensureVisitor(req);
  if (visitor) visitor = check(await req.sb.from("visitors").update(patch).eq("id", visitor.id).select().single());
  if (owner) owner = check(await req.sb.from("owners").update(patch).eq("id", owner.id).select().single());
  res.json({ visitor, owner });
}));

// ---------- favourites ----------
r.get("/saved", handle(async (req, res) => {
  requireUser(req);
  const v = await myVisitor(req);
  if (!v) return res.json([]);
  res.json(check(await req.sb.from("saved_properties").select("property_id, created_at").eq("visitor_id", v.id).order("created_at", { ascending: false })) || []);
}));
r.post("/saved/:propertyId", handle(async (req, res) => {
  const v = await ensureVisitor(req);
  const { error } = await req.sb.from("saved_properties").insert({ visitor_id: v.id, property_id: req.params.propertyId });
  if (error && error.code !== "23505") throw error;                                 // already saved = fine
  res.json({ saved: true });
}));
r.delete("/saved/:propertyId", handle(async (req, res) => {
  const v = await myVisitor(req);
  if (v) check(await req.sb.from("saved_properties").delete().eq("visitor_id", v.id).eq("property_id", req.params.propertyId));
  res.json({ saved: false });
}));

// ---------- enquiries ----------
r.post("/inquiries", handle(async (req, res) => {
  const message = String(req.body.message || "").trim();
  if (!message) throw new ApiError(400, "Please write a message.");
  if (message.length > 2000) throw new ApiError(400, "Your message is too long (2000 characters max).");
  const v = await ensureVisitor(req);
  res.json(check(await req.sb.from("inquiries").insert({ property_id: req.body.property_id, visitor_id: v.id, message }).select().single()));
}));

// ---------- visits ----------
r.post("/bookings", handle(async (req, res) => {
  const t = new Date(req.body.requested_time);
  if (isNaN(t)) throw new ApiError(400, "Please pick a time slot.");
  if (t.getTime() <= Date.now()) throw new ApiError(400, "That time has already passed. Please pick another.");
  const v = await ensureVisitor(req);
  const row = { property_id: req.body.property_id, visitor_id: v.id, requested_time: req.body.requested_time };
  if ((await getFeatures()).visits) {              // visit details exist once the visits migration is pushed
    const type = req.body.visit_type || "in_person", guests = Number(req.body.guests || 1), note = String(req.body.visitor_note || "").trim();
    if (!["in_person", "video"].includes(type)) throw new ApiError(400, "Visit type must be in person or video.");
    if (!Number.isInteger(guests) || guests < 1 || guests > 10) throw new ApiError(400, "Guests must be between 1 and 10.");
    if (note.length > 500) throw new ApiError(400, "The note can be at most 500 characters.");
    Object.assign(row, { visit_type: type, guests, visitor_note: note || null });
  }
  res.json(check(await req.sb.from("tour_bookings").insert(row).select().single()));
}));

// My visits (as a buyer)
r.get("/bookings/mine", handle(async (req, res) => {
  requireUser(req);
  const v = await myVisitor(req);
  if (!v) return res.json([]);
  res.json(check(await req.sb.from("tour_bookings").select("*, properties(id, title, city, locality)").eq("visitor_id", v.id).order("requested_time", { ascending: false })) || []);
}));

// History of one visit (requested, confirmed, rescheduled ...). The database only shows it to the visitor and the seller.
r.get("/bookings/:id/events", handle(async (req, res) => {
  requireUser(req);
  if (!(await getFeatures()).visits) return res.json([]);
  res.json(check(await req.sb.from("visit_events").select("id, event, actor, visit_time, note, created_at").eq("booking_id", req.params.id).order("created_at")) || []);
}));

// Change a visit (buyer: accept/cancel; seller: accept/decline/reschedule/complete).
// The database rules decide who may change what; we only pass on these fields.
r.patch("/bookings/:id", handle(async (req, res) => {
  requireUser(req);
  const patch = {};
  ["status", "requested_time", "seller_note"].forEach((k) => { if (k in req.body) patch[k] = req.body[k]; });
  if (!Object.keys(patch).length) throw new ApiError(400, "Nothing to change.");
  const rows = check(await req.sb.from("tour_bookings").update(patch).eq("id", req.params.id).select());
  if (!rows || !rows.length) throw new ApiError(403, "No change was saved (you may not be allowed to change this visit).");
  res.json(rows[0]);
}));

export default r;
