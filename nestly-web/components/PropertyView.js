"use client";
// One property's full page (also used as the seller's "Preview").
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "./AppProvider";
import { VISIT_TYPE } from "./VisitInfo";
import { VerifyBadge } from "./PropertyCard";
import Visualizer from "./Visualizer";
import EmptyState from "./EmptyState";
import { stepIn } from "@/lib/stepIn";
import { sfx } from "@/lib/sound";
import { downloadIcs } from "@/lib/calendar";
import VirtualTour, { PixabayCredit, isPixabay } from "./VirtualTour";
import { Tour, FloorPlan, Features, LocationBlock } from "./explore";
import { Msg, Modal, Spinner, Val } from "./ui";
import SlotPicker from "./SlotPicker";
import { api, getListing } from "@/lib/api";
import { inr, priceText, offerLabel, TYPE_LABEL, FURN_LABEL, availText, configText, fmtDateTime, emiMonthly, perDay, youtubeLink, friendlyError, PLACEHOLDER } from "@/lib/format";

export default function PropertyView({ id }) {
  const { user, ready, features, savedIds, toggleSaved, compare, toggleCompare, toast, requireLogin } = useApp();
  const [res, setRes] = useState(undefined), [images, setImages] = useState([]), [err, setErr] = useState(null);
  const [tab, setTab] = useState("overview"), [mainImg, setMainImg] = useState(0), [modal, setModal] = useState(null), [pubMsg, setPubMsg] = useState(null), [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await getListing(id);
      setRes(r);
      if (r) {
        setImages(await api("GET", `/properties/${id}/images`));
        if (!r.isMine && !r.ownedByMe) api("POST", `/properties/${id}/view`).catch(() => {});   // +1 view (ignored if it fails)
      }
    } catch (e) { setErr(friendlyError(e)); }
  }, [id]);
  useEffect(() => { if (ready) load(); }, [ready, user, load]);
  useEffect(() => { const h = (window.location.hash || "").replace("#", ""); if (["overview", "features", "location", "plan", "tour", "video", "visualize"].includes(h)) setTab(h); }, []);   // e.g. /property/1#tour

  useEffect(() => { if (res && res.listing && (res.listing.owner_verified || res.listing.verification_status === "verified")) { const a = setTimeout(sfx.verifyTick, 650), b = setTimeout(sfx.success, 1000); return () => { clearTimeout(a); clearTimeout(b); }; } }, [res]);

  if (err) return <div className="container"><Msg kind="err" text={"Couldn't load this property: " + err} onRetry={load} /></div>;
  if (res === undefined) return <div className="container"><Spinner /></div>;
  if (!res) return <div className="container"><EmptyState title="We couldn't find this home" text="It may have been unpublished. Let's find you another."><Link className="btn" href="/">Back to home</Link></EmptyState></div>;

  const p = res.listing, isMine = res.isMine;
  const photos = images.map((i) => i.image_url);
  if (!photos.length && p.cover_image_url) photos.push(p.cover_image_url);
  const num = (v, s = "") => (v === null || v === undefined ? <Val v={null} /> : Number(v).toLocaleString("en-IN") + s);
  const parking = p.parking_spots == null ? <Val v={null} /> : p.parking_spots === 0 ? "No parking" : `${p.parking_spots} spot${p.parking_spots > 1 ? "s" : ""}`;
  const video = youtubeLink(p.video_url);
  const loc = p.address || [p.locality, p.city].filter(Boolean).join(", ");
  const tabs = [["overview", "Overview"], ["features", "Features"], ["location", "Location"], ["plan", "Floor plan"], ["tour", features.tours && p.has_tour ? "🧭 Virtual tour" : "360° tour"], ...(video ? [["video", "Video"]] : []), ...(p.featured_rank != null ? [["visualize", "✨ Visualize"]] : [])];
  function go(k, scroll) {
    setTab(k);
    try { window.history.replaceState(null, "", "#" + k); } catch {}
    if (scroll) setTimeout(() => { const el = document.getElementById("prop-tabs"); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: "smooth" }); }, 30);
  }
  const Fact = ({ k, children }) => <div><dt>{k}</dt><dd>{children}</dd></div>;

  async function togglePublish() {
    const publish = p.status !== "published";
    if (publish && !p.cover_image_url && !confirm("This listing has no photos yet. Publish anyway?")) return;
    setBusy(true); setPubMsg(null);
    try {
      await api("POST", `/seller/properties/${p.id}/status`, { status: publish ? "published" : "draft" });
      toast(publish ? "Published ✓ It now appears in search." : "Unpublished ✓ It is hidden from buyers.");
      await load();
    } catch (e) { setPubMsg((publish ? "Not published. " : "Not unpublished. ") + friendlyError(e)); }
    setBusy(false);
  }
  async function fav() {
    if (!requireLogin("Log in to save favourites.")) return;
    try { const on = await toggleSaved(p.id); if (on) sfx.heart(); toast(on ? "Saved to favourites" : "Removed from favourites", false, { undo: () => toggleSaved(p.id).catch(() => {}) }); } catch (e) { toast(friendlyError(e), true); }
  }

  return (
    <div className="container">
      {isMine && <>
        <div className="preview-banner"><span><strong>Preview.</strong> Status: <span className={`status st-${p.status}`}>{p.status === "draft" ? "draft (not public)" : p.status}</span> — buyers {p.status === "published" ? "can see" : "cannot see"} this listing.</span>
          <span><Link className="btn btn-small btn-ghost" href={`/seller/edit/${p.id}`}>Edit</Link>{" "}
            <button className="btn btn-small" disabled={busy} onClick={togglePublish}>{p.status === "published" ? "Unpublish" : "Publish"}</button>{" "}
            <Link className="btn btn-small btn-ghost" href="/seller">Dashboard</Link></span></div>
        <Msg kind="err" text={pubMsg} onRetry={togglePublish} />
      </>}
      <div className="detail-head late" style={{ "--j": 0 }}><h1>{p.title}</h1>
        <div className="tags"><span className="tag">{offerLabel(p)}</span>{p.verification_status && <VerifyBadge p={p} />}<span className="tag tag-av">{availText(p)}</span>
          {p.is_demo && <span className="tag tag-demo">Demo listing</span>}</div>
        {p.featured_rank != null && <p><a className="btn btn-ghost" href="#visualize" onClick={(e) => { e.preventDefault(); go("visualize", true); }}>✨ Visualize this home</a></p>}
        {features.tours && p.has_tour && <p><a className="btn" href="#tour" onClick={(e) => { e.preventDefault(); sfx.stepIn(); const h = stepIn(e.currentTarget, photos[0], () => { go("tour", true); setTimeout(() => h.dismiss(), 150); }); }}>Step in</a> <span className="small muted">Take the virtual tour</span></p>}
        <p className="muted">📍 {loc}</p></div>
      <div className="gallery">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="main" style={{ viewTransitionName: "prop-hero" }} src={photos[mainImg] || PLACEHOLDER} alt={`Main photo of ${p.title}`} onLoad={() => window.__vtResolve && window.__vtResolve()} />
        <div className="thumbs">{photos.map((u, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={u} className={i === mainImg ? "sel" : ""} alt={`Photo ${i + 1}`} onClick={() => setMainImg(i)} />
        ))}</div>
        {photos.some(isPixabay) ? <PixabayCredit /> : p.is_demo && <p className="small muted credit">Photos are illustrative and may include artist renderings.</p>}
      </div>
      <div className="detail-cols late" style={{ "--j": 2 }}><div>
        <div className="ptabs" role="tablist" aria-label="Property sections" id="prop-tabs">
          {tabs.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={"ptab" + (tab === k ? " on" : "")} onClick={() => go(k)}>{label}</button>)}
        </div>
        {tab === "overview" && <section className="card sec"><h2>Property overview</h2>
          <div className="price-big">{priceText(p)}</div>
          {p.listing_type === "rent" && <div className="small muted">about {inr(perDay(p.price))} a day</div>}
          {(p.listing_type !== "rent" || p.sale_price != null) && <div className="small muted" title="Estimate only: 8.5% interest, 20 years, 20% down payment">Estimated EMI about {inr(emiMonthly(p.listing_type !== "rent" ? p.price : p.sale_price))}/month <span>(estimate: 8.5% interest, 20 years, 20% down)</span></div>}{p.sale_price != null && <div className="muted">Also available to buy: <strong>{inr(p.sale_price)}</strong></div>}
          <dl className="facts-grid" style={{ marginTop: 14 }}>
            <Fact k="Listing">{offerLabel(p)}</Fact>
            <Fact k="Category"><Val v={p.category ? p.category.charAt(0).toUpperCase() + p.category.slice(1) : null} /></Fact>
            <Fact k="Property type"><Val v={TYPE_LABEL[p.property_type]} /></Fact><Fact k="Configuration"><Val v={configText(p)} /></Fact>
            <Fact k="Built-up area">{num(p.area_sqft, " sq ft")}</Fact><Fact k="Carpet area">{num(p.carpet_area_sqft, " sq ft")}</Fact>
            <Fact k="Bedrooms"><Val v={p.bedrooms} /></Fact><Fact k="Bathrooms"><Val v={p.bathrooms} /></Fact>
            <Fact k="Balcony">{(p.amenities || []).length ? ((p.amenities || []).includes("balcony") ? "Yes" : "No") : <Val v={null} />}</Fact>
            <Fact k="Floor number"><Val v={p.floor_number} /></Fact><Fact k="Total floors"><Val v={p.total_floors} /></Fact>
            <Fact k="Property age"><Val v={p.property_age_years} suffix=" years" /></Fact><Fact k="Furnishing"><Val v={FURN_LABEL[p.furnishing]} /></Fact>
            <Fact k="Parking">{parking}</Fact><Fact k="Availability">{availText(p)}</Fact>
            <Fact k="Security deposit">{p.security_deposit != null ? inr(p.security_deposit) : <Val v={null} />}</Fact>
            <Fact k="Maintenance">{p.maintenance_monthly != null ? inr(p.maintenance_monthly) + "/month" : <Val v={null} />}</Fact>
            <Fact k="Verification">{p.verification_status || p.owner_verified ? <><VerifyBadge p={p} /><div className="small muted">Demo verification, not a legal check.</div></> : <Val v={null} />}</Fact><Fact k="Listed by"><Val v={p.owner_name} /></Fact>
          </dl>
          <h3 style={{ marginTop: 18 }}>About this property</h3>
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{p.description || <span className="np muted">Not provided</span>}</p></section>}
        {tab === "features" && <section className="card sec"><h2>Features &amp; selling points</h2><Features p={p} /></section>}
        {tab === "location" && <section className="card sec"><h2>Location</h2><LocationBlock p={p} /></section>}
        {tab === "plan" && <section className="card sec"><h2>Floor plan &amp; layout</h2><FloorPlan p={p} /></section>}
        {tab === "visualize" && p.featured_rank != null && <Visualizer p={p} images={images} />}
        {tab === "tour" && (features.tours && p.has_tour
          ? <section className="card sec" id="tour"><h2>🧭 Virtual tour</h2><VirtualTour propertyId={p.id} photos={photos} />{photos.some(isPixabay) && <PixabayCredit />}</section>
          : <section className="card sec"><h2>🧭 360° virtual tour</h2><Tour propertyId={p.id} /></section>)}
        {tab === "video" && video && <section className="card sec"><h2>Video</h2><a href={video} target="_blank" rel="noopener noreferrer">Watch the property video ↗</a></section>}
      </div>
        {!isMine && <div className="action-col card">
          <button className={"btn btn-ghost" + (savedIds.has(p.id) ? " saved" : "")} onClick={fav}>{savedIds.has(p.id) ? "♥ Saved" : "♡ Favourite"}</button>
          <button className="btn btn-ghost" onClick={() => { const r = toggleCompare(p.id); if (r !== null) { sfx.compare(r); toast(r ? "Added to compare" : "Removed from compare"); } }}>{compare.includes(p.id) ? "✓ In compare list" : "+ Compare"}</button>
          <button className="btn btn-soft" onClick={() => requireLogin("Log in to send an enquiry.") && setModal("enq")}>✉ Enquire</button>
          <button className={"btn " + (features.tours && p.has_tour ? "btn-soft" : "")} onClick={() => requireLogin("Log in to schedule a visit.") && setModal("visit")}>📅 Schedule a Visit</button>
          <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text=" + encodeURIComponent(`Take a look at this home on Aangan: ${p.title}, ${priceText(p)}${loc ? " · " + loc : ""}\n${typeof window !== "undefined" ? window.location.origin + "/property/" + p.id : ""}`)}>Share on WhatsApp</a>
          <button className="btn btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(window.location.origin + "/property/" + p.id); toast("Link copied"); } catch { toast("Couldn't copy. Long-press the address bar to copy.", true); } }}>Copy link</button>
          <small className="muted">Seller contact details are shared only after you enquire or book.</small>
        </div>}
      </div>
      {modal === "enq" && <EnquiryModal p={p} onClose={() => setModal(null)} />}
      {modal === "visit" && <VisitModal p={p} onClose={() => setModal(null)} />}
    </div>
  );
}

function EnquiryModal({ p, onClose }) {
  const [message, setMessage] = useState(""), [msg, setMsg] = useState(null), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  async function send(e) {
    e && e.preventDefault();
    if (!message.trim()) { setMsg({ kind: "err", text: "Please write a message." }); return; }
    setBusy(true);
    try { await api("POST", "/inquiries", { property_id: p.id, message: message.trim() }); setSent(true); setMsg({ kind: "ok", text: "Sent ✓ The seller will see your enquiry on their dashboard." }); }
    catch (err) { setMsg({ kind: "err", text: "Not sent. " + friendlyError(err), retry: true }); }
    setBusy(false);
  }
  return (
    <Modal title="Enquire about this property" onClose={onClose}>
      <p className="muted small">{p.title}</p>
      {!sent && <form onSubmit={send} data-dirty={message ? "1" : undefined}>
        <div className="field"><label>Your message</label><textarea maxLength={2000} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi, is this still available? I'd like to know more." /></div>
        <button className="btn" type="submit" disabled={busy}>Send enquiry</button></form>}
      {msg && <Msg kind={msg.kind} text={msg.text} onRetry={msg.retry ? send : undefined} />}
    </Modal>
  );
}

function VisitModal({ p, onClose }) {
  const { features } = useApp();
  const [vtype, setVtype] = useState("in_person"), [guests, setGuests] = useState(1), [vnote, setVnote] = useState("");
  const [iso, setIso] = useState(null), [msg, setMsg] = useState(null), [done, setDone] = useState(false), [busy, setBusy] = useState(false), [reloadKey, setReloadKey] = useState(0);
  async function book() {
    if (!iso) { setMsg({ kind: "err", text: "Please pick a time slot." }); return; }
    setBusy(true);
    try {
      await api("POST", "/bookings", { property_id: p.id, requested_time: iso, ...(features.visits ? { visit_type: vtype, guests: Number(guests), visitor_note: vnote.trim() } : {}) });
      sfx.bell(); setDone(true); setMsg({ kind: "ok", text: `Booked ✓ Visit requested for ${fmtDateTime(iso)}. Status: requested. Track it under "My visits".` });
    } catch (e) {
      if (e.code === "23505") { setMsg({ kind: "err", text: "That time was just booked. Please pick another." }); setIso(null); setReloadKey((k) => k + 1); }
      else setMsg({ kind: "err", text: "Not booked. " + friendlyError(e), retry: true });
    }
    setBusy(false);
  }
  return (
    <Modal title="Schedule a visit" onClose={onClose}>
      <p className="muted small">{p.title}</p>
      {!done && <SlotPicker propertyId={p.id} value={iso} onChange={setIso} reloadKey={reloadKey} />}
      {!done && features.visits && <>
        <div className="grid3">
          <div className="field"><label>Visit type</label><select value={vtype} onChange={(e) => setVtype(e.target.value)}>{Object.entries(VISIT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label>Guests</label><input type="number" min="1" max="10" value={guests} onChange={(e) => setGuests(e.target.value)} /></div>
        </div>
        <div className="field"><label>Note for the seller (optional)</label><input maxLength={500} value={vnote} onChange={(e) => setVnote(e.target.value)} placeholder="e.g. I'll come with my family" /></div></>}
      {msg && <Msg kind={msg.kind} text={msg.text} onRetry={msg.retry ? book : undefined} />}
      {!done && <button className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={book}>Request visit</button>}
      {done && iso && <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => downloadIcs({ title: "Home visit: " + p.title, startIso: iso, location: [p.address, p.locality, p.city].filter(Boolean).join(", "), description: "Visit requested on Aangan. Status: requested." })}>📅 Add to calendar</button>}
    </Modal>
  );
}
