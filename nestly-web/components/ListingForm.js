"use client";
// Create / edit a listing, with photo and floor-plan uploads (sent to the Node API).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "./AppProvider";
import { Msg, Spinner } from "./ui";
import { api } from "@/lib/api";
import { TYPE_LABEL, FURN_LABEL, AMENITIES, friendlyError } from "@/lib/format";

const ALLOWED_IMG = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMG = 5 * 1024 * 1024;
function checkImage(file) {
  if (!ALLOWED_IMG.includes(file.type)) return `"${file.name}" is not allowed. Use JPG, PNG or WEBP.`;
  if (file.size > MAX_IMG) return `"${file.name}" is bigger than 5 MB.`;
  return null;
}
const NUM = ["price", "bedrooms", "bathrooms", "area_sqft", "floor_number", "total_floors", "parking_spots", "property_age_years", "security_deposit", "maintenance_monthly"];
const TXT = ["title", "listing_type", "property_type", "city", "locality", "address", "description", "furnishing", "available_from", "video_url"];

export default function ListingForm({ editId }) {
  const { toast } = useApp();
  const router = useRouter();
  const [f, setF] = useState(null), [images, setImages] = useState([]), [planUrl, setPlanUrl] = useState(null);
  const [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [loadErr, setLoadErr] = useState(null);
  const photosRef = useRef(null), planRef = useRef(null), savedId = useRef(editId || null);

  const load = async () => {
    setLoadErr(null);
    try {
      const me = await api("GET", "/me");
      if (!me.owner) { router.replace("/seller"); return; }
      let p = { listing_type: "sale", property_type: "apartment", amenities: [] };
      if (editId) {
        const r = await api("GET", `/seller/properties/${editId}`);
        p = r.listing; setImages(r.images); setPlanUrl(p.floor_plan_url);
      }
      const known = new Set(AMENITIES);
      const v = {};
      [...NUM, ...TXT].forEach((k) => (v[k] = p[k] === null || p[k] === undefined ? "" : String(p[k])));
      v.amenities = (p.amenities || []).filter((a) => known.has(a));
      v.other_amenities = (p.amenities || []).filter((a) => !known.has(a)).join(", ");
      setF(v);
    } catch (e) { setLoadErr(e.status === 404 ? "Listing not found." : friendlyError(e)); }
  };
  useEffect(() => { load(); }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loadErr) return <div className="container"><Msg kind="err" text={loadErr} onRetry={load} /></div>;
  if (!f) return <div className="container"><Spinner /></div>;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setDirty(true); };
  const toggleAm = (a) => { setF({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] }); setDirty(true); };

  async function removePhoto(img) {
    if (!confirm("Remove this photo?")) return;
    try { await api("DELETE", `/seller/images/${img.id}`); setImages(images.filter((i) => i.id !== img.id)); toast("Photo removed"); }  // the server keeps the cover in step
    catch (e) { setMsg({ kind: "err", text: friendlyError(e) }); }
  }
  async function removePlan() {
    if (!confirm("Remove the floor plan?")) return;
    try { await api("DELETE", `/seller/properties/${editId}/floor-plan`); setPlanUrl(null); toast("Floor plan removed"); }
    catch (e) { setMsg({ kind: "err", text: friendlyError(e) }); }
  }

  async function save(e) {
    e && e.preventDefault();
    const photos = Array.from(photosRef.current.files || []), plan = planRef.current.files[0];
    for (const file of [...photos, ...(plan ? [plan] : [])]) { const bad = checkImage(file); if (bad) return setMsg({ kind: "err", text: bad }); }
    const n = (k) => (f[k] === "" ? null : Number(f[k])), t = (k) => (f[k] || "").trim() || null;
    if ((f.title || "").trim().length < 3) return setMsg({ kind: "err", text: "Please enter a title (at least 3 characters)." });
    if (f.price === "" || Number(f.price) < 0) return setMsg({ kind: "err", text: "Please enter a price." });
    if (!(f.city || "").trim()) return setMsg({ kind: "err", text: "Please enter the city." });
    if (t("video_url") && !/^https:\/\//i.test(t("video_url"))) return setMsg({ kind: "err", text: "The video link must start with https://" });
    if (n("floor_number") !== null && n("total_floors") !== null && n("floor_number") > n("total_floors")) return setMsg({ kind: "err", text: "Floor can't be higher than total floors." });
    const amenities = [...new Set([...f.amenities, ...f.other_amenities.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)])];
    // NOTE: we never send id, owner_id, status, verification_status or view_count.
    const row = { amenities };
    NUM.forEach((k) => (row[k] = n(k)));
    TXT.forEach((k) => (row[k] = t(k)));
    row.title = f.title.trim(); row.city = f.city.trim();
    setBusy(true); setMsg({ kind: "info", text: "Saving…" });
    try {
      if (savedId.current) await api("PATCH", `/seller/properties/${savedId.current}`, row);
      else savedId.current = (await api("POST", "/seller/properties", row)).id;      // new listings start as drafts
      if (photos.length) {
        setMsg({ kind: "info", text: "Uploading photos…" });
        const fd = new FormData(); photos.forEach((file) => fd.append("photos", file));
        await api("POST", `/seller/properties/${savedId.current}/images`, fd);        // the first photo becomes the cover
        photosRef.current.value = "";
      }
      if (plan) {
        setMsg({ kind: "info", text: "Uploading floor plan…" });
        const fd = new FormData(); fd.append("floorplan", plan);
        await api("POST", `/seller/properties/${savedId.current}/floor-plan`, fd);
        planRef.current.value = "";
      }
      setDirty(false); toast("Saved ✓");
      router.push(`/seller/preview/${savedId.current}`);
    } catch (err) { setMsg({ kind: "err", text: "Not saved completely. " + friendlyError(err) + " Your details are still here.", retry: true }); setBusy(false); }
  }

  const Num = ({ k, label, ...rest }) => <div className="field"><label>{label}</label><input type="number" value={f[k]} onChange={set(k)} {...rest} /></div>;
  return (
    <div className="container" style={{ maxWidth: 820 }}><h2>{editId ? "Edit listing" : "Create a listing"}</h2>
      <form className="card" noValidate onSubmit={save} data-dirty={dirty ? "1" : undefined}>
        <div className="field"><label>Title *</label><input required minLength={3} maxLength={150} value={f.title} onChange={set("title")} placeholder="e.g. Bright 2BHK in Indiranagar" /></div>
        <div className="grid3">
          <div className="field"><label>Buy or rent *</label><select value={f.listing_type} onChange={set("listing_type")}><option value="sale">For sale</option><option value="rent">For rent</option></select></div>
          <div className="field"><label>Property type *</label><select value={f.property_type} onChange={set("property_type")}>{Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label>Price in ₹ * <span className="muted small">{f.listing_type === "rent" ? "(per month)" : "(total)"}</span></label><input type="number" min="0" step="1" required value={f.price} onChange={set("price")} /></div>
        </div>
        <div className="grid3">
          <div className="field"><label>City *</label><input required value={f.city} onChange={set("city")} /></div>
          <div className="field"><label>Locality</label><input value={f.locality} onChange={set("locality")} /></div>
          <div className="field"><label>Address</label><input value={f.address} onChange={set("address")} /></div>
        </div>
        <div className="grid3">
          {Num({ k: "bedrooms", label: "Bedrooms", min: 0, max: 50 })}{Num({ k: "bathrooms", label: "Bathrooms", min: 0, max: 50 })}{Num({ k: "area_sqft", label: "Area (sq ft)", min: 1, step: "any" })}
          {Num({ k: "floor_number", label: "Floor", min: -2, max: 200 })}{Num({ k: "total_floors", label: "Total floors", min: 0, max: 200 })}{Num({ k: "parking_spots", label: "Parking spots", min: 0, max: 20 })}
          {Num({ k: "property_age_years", label: "Property age (years)", min: 0, max: 200 })}
          <div className="field"><label>Furnishing</label><select value={f.furnishing} onChange={set("furnishing")}><option value="">Not provided</option>{Object.entries(FURN_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label>Available from</label><input type="date" value={f.available_from} onChange={set("available_from")} /></div>
          {Num({ k: "security_deposit", label: "Security deposit (₹)", min: 0 })}{Num({ k: "maintenance_monthly", label: "Maintenance (₹/month)", min: 0 })}
        </div>
        <div className="field"><label>Amenities</label><div className="checks">
          {AMENITIES.map((a) => <label key={a}><input type="checkbox" checked={f.amenities.includes(a)} onChange={() => toggleAm(a)} /> {a}</label>)}</div>
          <input placeholder="Other amenities, separated by commas" value={f.other_amenities} onChange={set("other_amenities")} style={{ marginTop: 8 }} /></div>
        <div className="field"><label>Description</label><textarea maxLength={5000} value={f.description} onChange={set("description")} /></div>

        <h3>Photos &amp; floor plan</h3>
        <div className="field"><label>Photos (JPG, PNG or WEBP, up to 5 MB each). The first photo is the cover.</label>
          <div className="photo-edit">{images.map((i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <figure key={i.id}><img src={i.image_url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => removePhoto(i)}>×</button></figure>
          ))}</div>
          <input type="file" ref={photosRef} accept="image/jpeg,image/png,image/webp" multiple onChange={() => setDirty(true)} /></div>
        <div className="field"><label>Floor plan image (a normal picture — it won&apos;t be clickable)</label>
          {planUrl && <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={planUrl} alt="Floor plan" style={{ maxWidth: 240, borderRadius: 8 }} /> <button type="button" className="btn btn-small btn-ghost" onClick={removePlan}>Remove</button></div>}
          <input type="file" ref={planRef} accept="image/jpeg,image/png,image/webp" onChange={() => setDirty(true)} /></div>
        <div className="field"><label>Video link (optional, e.g. a YouTube link starting with https://)</label><input type="url" placeholder="https://" value={f.video_url} onChange={set("video_url")} /></div>
        {msg && <Msg kind={msg.kind} text={msg.text} onRetry={msg.retry ? save : undefined} />}
        <button className="btn" type="submit" disabled={busy}>{editId ? "Save changes" : "Save draft & preview"}</button>{" "}
        <Link className="btn btn-ghost" href="/seller">Cancel</Link>
      </form>
    </div>
  );
}
