// Seller APIs: own listings, photo/floor-plan uploads, enquiries and visit requests received.
import { Router } from "../express-lite.js";
import multer from "../multer-lite.js";
import { check, handle, ApiError, BUCKET, getFeatures, supabaseUrl, supabaseKey } from "../supabase.js";
import { myOwner } from "./me.js";

const r = Router();
const ALLOWED_IMG = ["image/jpeg", "image/png", "image/webp"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, cb) => cb(ALLOWED_IMG.includes(file.mimetype) ? null : new ApiError(400, `"${file.originalname}" is not allowed. Use JPG, PNG or WEBP.`), true),
});
// multer errors (too big, wrong type) -> friendly JSON
const files = (mw) => (req, res, next) => mw(req, res, (err) => {
  if (!err) return next();
  const msg = err.code === "LIMIT_FILE_SIZE" ? "A photo is bigger than 5 MB." : err.code === "LIMIT_FILE_COUNT" ? "Too many files (20 max)." : err.message;
  res.status(400).json({ error: msg });
});

// Every seller route needs a logged-in user who has switched to the seller side.
async function needOwner(req) {
  if (!req.user) throw new ApiError(401, "Please log in first.");
  const owner = await myOwner(req);
  if (!owner) throw new ApiError(403, "Switch to the seller side first.");
  return owner;
}
async function myListing(req, owner) {
  const p = check(await req.sb.from("properties").select("*").eq("id", req.params.id).eq("owner_id", owner.id).maybeSingle());
  if (!p) throw new ApiError(404, "Listing not found.");
  return p;
}

// ---------- listing fields a seller may write (never id, owner_id, status, verification_status, view_count) ----------
const BASE_FIELDS = ["title", "listing_type", "property_type", "price", "city", "locality", "address", "description", "bedrooms", "bathrooms",
  "area_sqft", "floor_number", "total_floors", "parking_spots", "property_age_years", "furnishing", "available_from",
  "security_deposit", "maintenance_monthly", "amenities", "video_url"];
const STAGE1_FIELDS = ["category", "sale_price", "carpet_area_sqft", "lat", "lng", "highlights", "nearby", "floor_plan", "floor_plan_description"];
async function listingRow(body, partial) {
  const allowed = [...BASE_FIELDS, ...((await getFeatures()).stage1 ? STAGE1_FIELDS : [])];
  const row = {};
  allowed.forEach((k) => { if (k in body) row[k] = body[k] === "" ? null : body[k]; });
  // same checks as the form, so bad data can't slip in another way
  if (!partial || "title" in row) { const t = String(row.title || "").trim(); if (t.length < 3) throw new ApiError(400, "Please enter a title (at least 3 characters)."); row.title = t; }
  if (!partial || "price" in row) { if (row.price === null || row.price === undefined || isNaN(Number(row.price)) || Number(row.price) < 0) throw new ApiError(400, "Please enter a price."); }
  if (!partial || "city" in row) { if (!String(row.city || "").trim()) throw new ApiError(400, "Please enter the city."); }
  if (row.video_url && !/^https:\/\//i.test(row.video_url)) throw new ApiError(400, "The video link must start with https://");
  if (row.floor_number != null && row.total_floors != null && Number(row.floor_number) > Number(row.total_floors)) throw new ApiError(400, "Floor can't be higher than total floors.");
  if ("amenities" in row && !Array.isArray(row.amenities)) row.amenities = [];
  return row;
}

// ---------- listings ----------
r.get("/seller/properties", handle(async (req, res) => {
  const owner = await needOwner(req);
  res.json(check(await req.sb.from("properties").select("*").eq("owner_id", owner.id).order("created_at", { ascending: false })) || []);
}));
r.get("/seller/properties/:id", handle(async (req, res) => {
  const owner = await needOwner(req);
  const p = await myListing(req, owner);
  const images = check(await req.sb.from("property_images").select("*").eq("property_id", p.id).order("sort_order")) || [];
  res.json({ listing: p, images });
}));
r.post("/seller/properties", handle(async (req, res) => {
  const owner = await needOwner(req);
  const row = await listingRow(req.body, false);
  res.json(check(await req.sb.from("properties").insert({ ...row, owner_id: owner.id }).select().single()));   // starts as a draft
}));
r.patch("/seller/properties/:id", handle(async (req, res) => {
  const owner = await needOwner(req);
  await myListing(req, owner);
  const row = await listingRow(req.body, true);
  res.json(check(await req.sb.from("properties").update(row).eq("id", req.params.id).select().single()));
}));
// Publish / unpublish / mark sold or rented
r.post("/seller/properties/:id/status", handle(async (req, res) => {
  const owner = await needOwner(req);
  await myListing(req, owner);
  const status = req.body.status;
  if (!["published", "draft", "sold", "rented"].includes(status)) throw new ApiError(400, "Unknown status.");
  const rows = check(await req.sb.from("properties").update({ status }).eq("id", req.params.id).select());
  if (!rows || !rows.length) throw new ApiError(400, "No change was saved.");
  res.json(rows[0]);
}));
r.delete("/seller/properties/:id", handle(async (req, res) => {
  const owner = await needOwner(req);
  await myListing(req, owner);
  check(await req.sb.from("properties").delete().eq("id", req.params.id));
  res.json({ deleted: true });
}));

// ---------- photos & floor plan (uploaded through this server into Supabase Storage) ----------
function storagePathFromUrl(url) {
  const marker = `/object/public/${BUCKET}/`, i = String(url || "").indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}
async function putFile(req, propertyId, file, tag) {
  const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${req.user.id}/${propertyId}/${Date.now()}-${tag}-${safe}`;         // storage rules: must start with the user's id
  check(await req.sb.storage.from(BUCKET).upload(path, file.buffer, { contentType: file.mimetype, upsert: false }));
  return req.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// POST /api/seller/properties/:id/images  (form field "photos", several files)
r.post("/seller/properties/:id/images", files(upload.array("photos", 20)), handle(async (req, res) => {
  const owner = await needOwner(req);
  const p = await myListing(req, owner);
  const list = req.files || [];
  if (!list.length) throw new ApiError(400, "No photos were sent.");
  const max = check(await req.sb.from("property_images").select("sort_order").eq("property_id", p.id).order("sort_order", { ascending: false }).limit(1));
  let next = max && max.length ? max[0].sort_order + 1 : 1;
  const added = [];
  for (let i = 0; i < list.length; i++) {
    const url = await putFile(req, p.id, list[i], i);
    added.push(check(await req.sb.from("property_images").insert({ property_id: p.id, image_url: url, sort_order: next++ }).select().single()));
  }
  if (!p.cover_image_url) check(await req.sb.from("properties").update({ cover_image_url: added[0].image_url }).eq("id", p.id));
  res.json(added);
}));

r.delete("/seller/images/:imageId", handle(async (req, res) => {
  const owner = await needOwner(req);
  const img = check(await req.sb.from("property_images").select("*").eq("id", req.params.imageId).maybeSingle());
  if (!img) throw new ApiError(404, "Photo not found.");
  req.params.id = img.property_id; await myListing(req, owner);
  check(await req.sb.from("property_images").delete().eq("id", img.id));
  const path = storagePathFromUrl(img.image_url); if (path) await req.sb.storage.from(BUCKET).remove([path]);
  const rest = check(await req.sb.from("property_images").select("image_url").eq("property_id", img.property_id).order("sort_order").limit(1)) || [];
  check(await req.sb.from("properties").update({ cover_image_url: rest[0] ? rest[0].image_url : null }).eq("id", img.property_id));  // keep the cover in step
  res.json({ deleted: true });
}));

r.post("/seller/properties/:id/floor-plan", files(upload.single("floorplan")), handle(async (req, res) => {
  const owner = await needOwner(req);
  const p = await myListing(req, owner);
  if (!req.file) throw new ApiError(400, "No floor plan was sent.");
  const url = await putFile(req, p.id, req.file, "plan");
  check(await req.sb.from("properties").update({ floor_plan_url: url }).eq("id", p.id));
  const old = storagePathFromUrl(p.floor_plan_url); if (old) await req.sb.storage.from(BUCKET).remove([old]);
  res.json({ floor_plan_url: url });
}));
r.delete("/seller/properties/:id/floor-plan", handle(async (req, res) => {
  const owner = await needOwner(req);
  const p = await myListing(req, owner);
  check(await req.sb.from("properties").update({ floor_plan_url: null }).eq("id", p.id));
  const old = storagePathFromUrl(p.floor_plan_url); if (old) await req.sb.storage.from(BUCKET).remove([old]);
  res.json({ deleted: true });
}));

// ---------- enquiries & visit requests on MY listings ----------
r.get("/seller/inquiries", handle(async (req, res) => {
  const owner = await needOwner(req);
  res.json(check(await req.sb.from("inquiries").select("*, visitors(name, phone, email), properties!inner(id, title, owner_id)")
    .eq("properties.owner_id", owner.id).order("created_at", { ascending: false })) || []);
}));
r.get("/seller/bookings", handle(async (req, res) => {
  const owner = await needOwner(req);
  res.json(check(await req.sb.from("tour_bookings").select("*, visitors(name, phone, email), properties!inner(id, title, owner_id)")
    .eq("properties.owner_id", owner.id).order("requested_time", { ascending: false })) || []);
}));

// ---------- AI "Write it for me" (Edge Function write-description, logged-in only, 20 a day) ----------
r.post("/seller/write-description", handle(async (req, res) => {
  await needOwner(req);
  let r2, out = null;
  try {
    r2 = await fetch(`${supabaseUrl()}/functions/v1/write-description`, { method: "POST", headers: { "Content-Type": "application/json", apikey: supabaseKey(), Authorization: `Bearer ${req.token}` },
      body: JSON.stringify({ facts: (req.body && req.body.facts) || {} }), signal: AbortSignal.timeout(40000) });
    out = await r2.json().catch(() => null);
  } catch { out = null; }
  if (!out) return res.status(503).json({ error: "The writing helper is busy right now. Please write the description yourself." });
  res.status(r2.status).json(out);
}));

// ---------- seller verification (DEMO: not a legal check) ----------
// Documents go to the PRIVATE "owner-documents" bucket at <user id>/<request id>/<file name>. Only pass/fail results are stored.
const DOC_BUCKET = "owner-documents";
const docUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(["application/pdf", "image/jpeg", "image/png"].includes(file.mimetype) ? null : new ApiError(400, "Documents must be PDF, JPG or PNG."), true) });

r.get("/seller/verification", handle(async (req, res) => {
  const owner = await needOwner(req);
  const reqs = check(await req.sb.from("verification_requests").select("*, verification_documents(doc_type, file_name, mime_type, size_bytes, created_at)").eq("owner_id", owner.id).order("created_at", { ascending: false }).limit(10)) || [];
  res.json({ status: owner.verification_status, requests: reqs });
}));
r.post("/seller/verification", handle(async (req, res) => {
  const owner = await needOwner(req);
  const pid = req.body && /^[0-9a-f-]{36}$/i.test(req.body.property_id || "") ? req.body.property_id : null;
  res.json(check(await req.sb.from("verification_requests").insert({ owner_id: owner.id, property_id: pid }).select().single()));
}));
r.post("/seller/verification/:id/documents", files(docUpload.single("file")), handle(async (req, res) => {
  const owner = await needOwner(req);
  const docType = req.body.doc_type;
  if (!["ownership", "id_proof"].includes(docType)) throw new ApiError(400, "Unknown document type.");
  if (!req.file) throw new ApiError(400, "No file was sent.");
  const vr = check(await req.sb.from("verification_requests").select("id").eq("id", req.params.id).eq("owner_id", owner.id).maybeSingle());
  if (!vr) throw new ApiError(404, "Verification request not found.");
  const safe = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
  const path = `${req.user.id}/${vr.id}/${docType}-${safe}`;
  check(await req.sb.storage.from(DOC_BUCKET).upload(path, req.file.buffer, { contentType: req.file.mimetype, upsert: true }));
  res.json(check(await req.sb.from("verification_documents").insert({ request_id: vr.id, doc_type: docType, storage_path: path, file_name: safe, mime_type: req.file.mimetype, size_bytes: req.file.size }).select("doc_type, file_name, size_bytes").single()));
}));
r.post("/seller/verification/:id/result", handle(async (req, res) => {
  await needOwner(req);
  const c = (req.body && req.body.checks) || {};
  const keep = {}; ["file_ok", "readable", "name_match", "address_match", "no_id_stored"].forEach((k) => { keep[k] = ["pass", "fail", "manual"].includes(c[k]) ? c[k] : "fail"; });   // pass/fail only
  const status = check(await req.sb.rpc("submit_verification_result", { p_request: req.params.id, p_checks: keep }));
  const row = check(await req.sb.from("verification_requests").select("*").eq("id", req.params.id).maybeSingle());
  res.json({ status, request: row });
}));

export default r;
