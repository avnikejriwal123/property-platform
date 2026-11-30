"use client";
// "List property" wizard: Basics -> Details -> Photos -> Verify & publish. Every step is saved as a draft, so nothing is lost.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "./AppProvider";
import { Msg, Spinner } from "./ui";
import { api } from "@/lib/api";
import { TYPE_LABEL, FURN_LABEL, AMENITIES, friendlyError, todayIST } from "@/lib/format";
import { sampleDocs } from "@/lib/samplePdf";
import { runChecks, CHECK_LABELS, OK_TYPES, MAX } from "@/lib/verifyDocs";

const ALLOWED_IMG = ["image/jpeg", "image/png", "image/webp"], MAX_IMG = 5 * 1024 * 1024;
const checkImage = (file) => (!ALLOWED_IMG.includes(file.type) ? `"${file.name}" is not allowed. Use JPG, PNG or WEBP.` : file.size > MAX_IMG ? `"${file.name}" is bigger than 5 MB.` : null);
const NUM = ["price", "bedrooms", "bathrooms", "area_sqft", "floor_number", "total_floors", "parking_spots", "property_age_years", "security_deposit", "maintenance_monthly"];
const TXT = ["title", "listing_type", "property_type", "city", "locality", "address", "description", "furnishing", "available_from", "video_url"];
const STEPS = ["Basics", "Details", "Photos", "Verify & publish"];

// a row of big tappable choices
function Pick({ value, options, onChange, label }) {
  return <div className="field"><label>{label}</label><div className="choices">{options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={String(value) === String(v)} className={"choice" + (String(value) === String(v) ? " on" : "")} onClick={() => onChange(String(v))}>{t}</button>)}</div></div>;
}

export default function ListingForm({ editId }) {
  const { toast } = useApp(), router = useRouter();
  const [f, setF] = useState(null), [images, setImages] = useState([]), [ownerName, setOwnerName] = useState("");
  const [step, setStep] = useState(0), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [loadErr, setLoadErr] = useState(null), [titleAuto, setTitleAuto] = useState(true);
  const savedId = useRef(editId || null), photosRef = useRef(null), t0 = useRef(Date.now());

  const load = async () => {
    setLoadErr(null);
    try {
      const me = await api("GET", "/me");
      if (!me.owner) { router.replace("/seller"); return; }
      setOwnerName(me.owner.name || "");
      let p = { listing_type: "sale", property_type: "apartment", bedrooms: 2, bathrooms: 2, furnishing: "semi_furnished", available_from: todayIST(), amenities: [] };   // smart defaults
      if (editId) { const r = await api("GET", `/seller/properties/${editId}`); p = r.listing; setImages(r.images); setTitleAuto(false); }
      const v = {}; [...NUM, ...TXT].forEach((k) => (v[k] = p[k] === null || p[k] === undefined ? "" : String(p[k])));
      v.amenities = p.amenities || [];
      setF(v);
    } catch (e) { setLoadErr(e.status === 404 ? "Listing not found." : friendlyError(e)); }
  };
  useEffect(() => { load(); }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loadErr) return <div className="container"><Msg kind="err" text={loadErr} onRetry={load} /></div>;
  if (!f) return <div className="container"><Spinner /></div>;

  const autoTitle = (g) => `${g.bedrooms === "0" ? "Studio" : (g.bedrooms || "2") + "BHK"} ${(TYPE_LABEL[g.property_type] || "home").toLowerCase()} ${g.listing_type === "rent" ? "for rent" : "for sale"} in ${g.locality || g.city || "your city"}`.replace(/^./, (c) => c.toUpperCase());
  const set = (k) => (e) => setField(k, e && e.target ? e.target.value : e);
  const setField = (k, v) => setF((o) => { const n = { ...o, [k]: v }; if (titleAuto && k !== "title" && ["listing_type", "property_type", "bedrooms", "locality", "city"].includes(k)) n.title = autoTitle(n); if (k === "title") setTitleAuto(false); return n; });
  const toggleAm = (a) => setF((o) => ({ ...o, amenities: o.amenities.includes(a) ? o.amenities.filter((x) => x !== a) : [...o.amenities, a] }));

  const rowFrom = (g) => {
    const n = (k) => (g[k] === "" ? null : Number(g[k])), t = (k) => (g[k] || "").trim() || null;
    const row = { amenities: g.amenities }; NUM.forEach((k) => (row[k] = n(k))); TXT.forEach((k) => (row[k] = t(k)));
    row.title = (g.title || "").trim() || autoTitle(g); row.city = (g.city || "").trim(); return row;
  };
  function validate(i) {
    if (i === 0) {
      if (f.price === "" || Number(f.price) < 0) return "Please enter a price.";
      if (!(f.city || "").trim()) return "Please enter the city.";
    }
    if (i === 1) {
      if (f.video_url && !/^https:\/\//i.test(f.video_url.trim())) return "The video link must start with https://";
      if (f.floor_number !== "" && f.total_floors !== "" && Number(f.floor_number) > Number(f.total_floors)) return "Floor can't be higher than total floors.";
    }
    return null;
  }
  // autosave the draft (create on first save, then update)
  async function saveDraft(g = f) {
    const row = rowFrom(g);
    if (savedId.current) await api("PATCH", `/seller/properties/${savedId.current}`, row);
    else savedId.current = (await api("POST", "/seller/properties", row)).id;
  }
  async function next() {
    const bad = validate(step); if (bad) return setMsg({ kind: "err", text: bad });
    setBusy(true); setMsg(null);
    try {
      if (step === 2) await uploadPhotos();
      else await saveDraft();
      setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setMsg({ kind: "err", text: "Not saved yet. " + friendlyError(e) + " Your details are still here.", retry: true }); }
    setBusy(false);
  }
  async function uploadPhotos() {
    await saveDraft();
    const photos = Array.from(photosRef.current.files || []);
    for (const file of photos) { const bad = checkImage(file); if (bad) throw new Error(bad); }
    if (photos.length) {
      const fd = new FormData(); photos.forEach((file) => fd.append("photos", file));
      const added = await api("POST", `/seller/properties/${savedId.current}/images`, fd);
      setImages((o) => [...o, ...added]); photosRef.current.value = "";
    }
  }
  async function removePhoto(img) {
    try { await api("DELETE", `/seller/images/${img.id}`); setImages(images.filter((i) => i.id !== img.id)); } catch (e) { setMsg({ kind: "err", text: friendlyError(e) }); }
  }
  async function writeIt() {
    setBusy(true); setMsg(null);
    try {
      const out = await api("POST", "/seller/write-description", { facts: { listing_type: f.listing_type, property_type: TYPE_LABEL[f.property_type], bedrooms: f.bedrooms, bathrooms: f.bathrooms, area_sqft: f.area_sqft, city: f.city, locality: f.locality, furnishing: FURN_LABEL[f.furnishing], floor_number: f.floor_number, total_floors: f.total_floors, parking_spots: f.parking_spots, amenities: f.amenities } });
      setField("description", out.text); toast("Written ✓ Please read it and edit anything you like.");
    } catch (e) { setMsg({ kind: "err", text: friendlyError(e) }); }
    setBusy(false);
  }
  async function finish(publish) {
    setBusy(true); setMsg(null);
    try {
      await saveDraft();
      if (publish) await api("POST", `/seller/properties/${savedId.current}/status`, { status: "published" });
      const mins = Math.max(1, Math.round((Date.now() - t0.current) / 60000));
      toast(publish ? `Published ✓ (took about ${mins} min)` : "Saved as a draft ✓"); router.push("/seller");
    } catch (e) { setMsg({ kind: "err", text: friendlyError(e), retry: true }); setBusy(false); }
  }

  const Num = ({ k, label, ...r }) => <div className="field"><label>{label}</label><input type="number" inputMode="numeric" value={f[k]} onChange={set(k)} {...r} /></div>;
  return (
    <div className="container wiz">
      <h2>{editId ? "Edit listing" : "List your property"}</h2>
      <div className="wiz-progress" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 4: ${STEPS[step]}`}>
        <div className="wiz-bar"><i style={{ transform: `scaleX(${(step + 1) / 4})` }} /></div>
        <ol>{STEPS.map((s, i) => <li key={s} className={i === step ? "on" : i < step ? "done" : ""}>{i < step ? "✓ " : ""}{s}</li>)}</ol>
      </div>
      <div className="card">
        {step === 0 && <>
          <Pick label="I want to" value={f.listing_type} onChange={(v) => setField("listing_type", v)} options={[["sale", "Sell"], ["rent", "Rent out"]]} />
          <Pick label="Property type" value={f.property_type} onChange={(v) => setField("property_type", v)} options={Object.entries(TYPE_LABEL)} />
          <div className="grid2">
            <div className="field"><label>Price in ₹ * <span className="muted small">{f.listing_type === "rent" ? "(per month)" : "(total)"}</span></label><input type="number" inputMode="numeric" min="0" value={f.price} onChange={set("price")} placeholder={f.listing_type === "rent" ? "e.g. 30000" : "e.g. 9500000"} /></div>
            <div className="field"><label>City *</label><input value={f.city} onChange={set("city")} placeholder="e.g. Bengaluru" /></div>
          </div>
          <div className="grid2">
            <div className="field"><label>Locality</label><input value={f.locality} onChange={set("locality")} placeholder="e.g. Indiranagar" /></div>
            <div className="field"><label>Address <span className="muted small">(shown on the listing)</span></label><input value={f.address} onChange={set("address")} /></div>
          </div>
          <div className="field"><label>Title <span className="muted small">(we suggest one; change it if you like)</span></label><input maxLength={150} value={f.title} onChange={set("title")} placeholder={autoTitle(f)} /></div>
        </>}

        {step === 1 && <>
          <div className="grid3">
            <Pick label="Bedrooms" value={f.bedrooms} onChange={(v) => setField("bedrooms", v)} options={[["0", "Studio"], [1, 1], [2, 2], [3, 3], [4, "4+"]]} />
            <Pick label="Bathrooms" value={f.bathrooms} onChange={(v) => setField("bathrooms", v)} options={[[1, 1], [2, 2], [3, 3], [4, "4+"]]} />
            <Num k="area_sqft" label="Area (sq ft)" min={1} step="any" />
          </div>
          <Pick label="Furnishing" value={f.furnishing} onChange={(v) => setField("furnishing", v)} options={Object.entries(FURN_LABEL)} />
          <div className="field"><label>Amenities</label><div className="choices">{AMENITIES.map((a) => <button key={a} type="button" className={"choice" + (f.amenities.includes(a) ? " on" : "")} aria-pressed={f.amenities.includes(a)} onClick={() => toggleAm(a)}>{a}</button>)}</div></div>
          <div className="field"><label>Description</label>
            <textarea maxLength={5000} value={f.description} onChange={set("description")} placeholder="A few calm, honest sentences about the home." />
            <button type="button" className="btn btn-soft btn-small" style={{ marginTop: 8 }} onClick={writeIt} disabled={busy}>✨ Write it for me</button> <span className="small muted">Uses what you entered. You can edit the result.</span></div>
          <details className="more"><summary>More details (optional)</summary>
            <div className="grid3" style={{ marginTop: 12 }}>
              <Num k="floor_number" label="Floor" min={-2} max={200} /><Num k="total_floors" label="Total floors" min={0} max={200} /><Num k="parking_spots" label="Parking spots" min={0} max={20} />
              <Num k="property_age_years" label="Property age (years)" min={0} max={200} />
              <div className="field"><label>Available from</label><input type="date" value={f.available_from} onChange={set("available_from")} /></div>
              <Num k="security_deposit" label="Security deposit (₹)" min={0} /><Num k="maintenance_monthly" label="Maintenance (₹/month)" min={0} />
            </div>
            <div className="field"><label>Video link (https://…)</label><input type="url" value={f.video_url} onChange={set("video_url")} placeholder="https://" /></div>
          </details>
        </>}

        {step === 2 && <>
          <div className="field"><label>Photos (JPG, PNG or WEBP, up to 5 MB each). The first one is the cover.</label>
            <div className="photo-edit">{images.map((i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <figure key={i.id}><img src={i.image_url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => removePhoto(i)}>×</button></figure>))}</div>
            <input type="file" ref={photosRef} accept="image/jpeg,image/png,image/webp" multiple /></div>
          <p className="muted">No photos yet? You can <b>add them later</b> from your dashboard. Listings with photos get more enquiries.</p>
        </>}

        {step === 3 && <Verify savedId={savedId.current} f={f} ownerName={ownerName} />}

        {msg && <Msg kind={msg.kind} text={msg.text} onRetry={msg.retry ? () => (step === 3 ? finish(true) : next()) : undefined} />}
        <div className="wiz-nav">
          {step > 0 ? <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)} disabled={busy}>Back</button> : <Link className="btn btn-ghost" href="/seller">Cancel</Link>}
          <span className="wiz-nav-right">
            {step === 2 && <button type="button" className="btn btn-ghost" onClick={() => { setMsg(null); saveDraft().then(() => setStep(3)).catch((e) => setMsg({ kind: "err", text: friendlyError(e) })); }} disabled={busy}>Add photos later</button>}
            {step < 3 && <button type="button" className="btn" onClick={next} disabled={busy}>{busy ? "Saving…" : step === 2 ? "Save photos & continue" : "Save & continue"}</button>}
            {step === 3 && <><button type="button" className="btn btn-ghost" onClick={() => finish(false)} disabled={busy}>Save as draft</button><button type="button" className="btn" onClick={() => finish(true)} disabled={busy}>Publish</button></>}
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------- step 4: demo verification ----------
function Verify({ savedId, f, ownerName }) {
  const [files, setFiles] = useState({}), [state, setState] = useState(null), [steps, setSteps] = useState([]), [result, setResult] = useState(null), [err, setErr] = useState(null), running = useRef(false);
  const listing = { city: f.city, locality: f.locality, address: f.address, title: f.title };

  async function go(docs) {
    if (running.current) return; running.current = true; setErr(null); setResult(null); setSteps([]); setState("checking");
    try {
      const bad = docs.find((d) => !OK_TYPES.includes(d.file.type) || d.file.size > MAX);
      const vr = await api("POST", "/seller/verification", { property_id: savedId });
      for (const d of docs) { if (bad) break; const fd = new FormData(); fd.append("file", d.file); fd.append("doc_type", d.type); await api("POST", `/seller/verification/${vr.id}/documents`, fd); }
      const checks = await runChecks(docs, ownerName, listing, (i, v) => setSteps((s) => { const n = [...s]; n[i] = v; return n; }));
      if (bad) { setResult({ status: "needs_review", reason: "A file type or size was not accepted. Use PDF, JPG or PNG up to 10 MB." }); }
      else { const out = await api("POST", `/seller/verification/${vr.id}/result`, { checks }); setResult({ status: out.status, reason: out.request && out.request.reason }); }
    } catch (e) { setErr(friendlyError(e)); }
    setState(null); running.current = false;
  }
  const demo = () => go(sampleDocs(ownerName, listing));
  const mine = () => { if (files.ownership && files.id_proof) go([{ type: "ownership", file: files.ownership }, { type: "id_proof", file: files.id_proof }]); };

  return (
    <div className="verify">
      <h3 style={{ marginTop: 0 }}>Verify your ownership <span className="small muted">(optional)</span></h3>
      <p className="muted">Upload two documents to earn the <b>Verified owner (demo)</b> badge. <b>Demo verification, not a legal check.</b> Your documents are stored privately; we never keep ID numbers or document text, only pass/fail results.</p>
      <div className="grid2">
        <div className="field"><label>Ownership proof <span className="muted small">(PDF, JPG, PNG, up to 10 MB)</span></label><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFiles((o) => ({ ...o, ownership: e.target.files[0] }))} /></div>
        <div className="field"><label>ID proof <span className="muted small">(PDF, JPG, PNG, up to 10 MB)</span></label><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFiles((o) => ({ ...o, id_proof: e.target.files[0] }))} /></div>
      </div>
      <div className="verify-btns">
        <button type="button" className="btn btn-soft" onClick={mine} disabled={!(files.ownership && files.id_proof) || state === "checking"}>Check my documents</button>
        <button type="button" className="btn btn-ghost" onClick={demo} disabled={state === "checking"}>Use demo documents</button>
      </div>
      <p className="small muted">Your profile name is <b>{ownerName || "(not set)"}</b>. The name in your documents should match it.</p>
      {(state === "checking" || steps.length > 0) && <ol className="checks-list" aria-live="polite">
        {CHECK_LABELS.map((l, i) => { const v = steps[i]; return <li key={l} className={v ? "r-" + v : state === "checking" && i === steps.length ? "run" : ""}><span className="mark" aria-hidden="true">{v === "pass" ? "✓" : v === "fail" ? "✕" : v === "manual" ? "!" : ""}</span>{l}{v === "manual" && <em> (needs a manual look)</em>}</li>; })}
      </ol>}
      {err && <Msg kind="err" text={err} />}
      {result && <div className={"verify-result " + (result.status === "verified" ? "ok" : "review")} role="status">
        <b>{result.status === "verified" ? "Verified (demo) ✓" : "Needs review"}</b>
        <span>{result.status === "verified" ? "You'll see the Verified owner (demo) badge on your listings. Demo verification, not a legal check." : result.reason || "A check did not pass."}</span></div>}
    </div>
  );
}
