"use client";
// Seller dashboard: my listings, enquiries received, visit requests.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import RequireLogin from "@/components/RequireLogin";
import { useApp } from "@/components/AppProvider";
import { Msg, Modal, Spinner } from "@/components/ui";
import SlotPicker from "@/components/SlotPicker";
import { VisitDetails, VisitHistory } from "@/components/VisitInfo";
import { api } from "@/lib/api";
import { priceText, fmtDateTime, friendlyError, PLACEHOLDER } from "@/lib/format";

export default function SellerPage() {
  return <RequireLogin msg="Log in to list and manage your properties."><Suspense fallback={<div className="container"><Spinner /></div>}><Seller /></Suspense></RequireLogin>;
}

function Seller() {
  const router = useRouter(), params = useSearchParams();
  const tab = params.get("tab") || "listings";
  const [owner, setOwner] = useState(undefined), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const load = () => { setErr(null); api("GET", "/me").then((m) => setOwner(m.owner)).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);

  if (err) return <div className="container"><Msg kind="err" text={err} onRetry={load} /></div>;
  if (owner === undefined) return <div className="container"><Spinner /></div>;
  if (!owner) return (
    <div className="container" style={{ maxWidth: 560 }}><div className="card center"><h2>Sell or rent out your home</h2>
      <p>List a property, get enquiries and manage visit requests. You can still buy and rent with the same login.</p>
      <button className="btn btn-gold" disabled={busy} onClick={async () => {
        setBusy(true);
        try { setOwner(await api("POST", "/me/owner")); } catch (e) { setErr(friendlyError(e)); }
        setBusy(false);
      }}>Start listing properties</button></div></div>
  );
  return (
    <div className="container">
      <div className="results-head"><h2 style={{ margin: 0 }}>Seller dashboard</h2><Link className="btn" href="/seller/new">+ New listing</Link></div>
      <div className="tabs">
        {[["listings", "Listings"], ["enquiries", "Enquiries"], ["visits", "Visit requests"], ["verification", "Verification"]].map(([t, label]) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => router.replace("/seller?tab=" + t)}>{label}</button>
        ))}
      </div>
      {tab === "listings" && <Listings />}
      {tab === "enquiries" && <Enquiries />}
      {tab === "visits" && <Visits />}
      {tab === "verification" && <Verification owner={owner} />}
    </div>
  );
}

// Calm status timeline of verification requests (DEMO verification, not a legal check)
const CHECKS = { file_ok: "File type and size", readable: "Document readable", name_match: "Owner name matches profile", address_match: "City / address matches listing", no_id_stored: "No ID numbers stored" };
function Verification({ owner }) {
  const [data, setData] = useState(null), [err, setErr] = useState(null);
  const load = () => { setErr(null); api("GET", "/seller/verification").then(setData).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);
  if (err) return <Msg kind="err" text={err} onRetry={load} />;
  if (!data) return <Spinner />;
  const verified = data.status === "demo_verified" || data.status === "verified";
  return (
    <div>
      <div className={"verify-result " + (verified ? "ok" : "review")} style={{ marginBottom: 16 }}>
        <b>{verified ? "Verified owner (demo) ✓" : "Not verified yet"}</b>
        <span>{verified ? "Your listings show the Verified owner (demo) badge." : "Add your documents in step 4 when you create or edit a listing."} <b>Demo verification, not a legal check.</b></span></div>
      {!data.requests.length && <p className="muted">No verification requests yet.</p>}
      {data.requests.map((r) => (
        <div className="card" key={r.id} style={{ marginBottom: 12 }}>
          <ol className="timeline">
            <li className="done"><b>Submitted</b><span className="small muted">{fmtDateTime(r.created_at)}</span></li>
            <li className={r.status === "submitted" ? "now" : "done"}><b>Checking</b><span className="small muted">{(r.verification_documents || []).length} of 2 documents</span></li>
            <li className={r.decided_at ? (r.status === "verified" ? "done" : "review") : ""}><b>{r.status === "verified" ? "Verified (demo)" : r.status === "needs_review" ? "Needs review" : "Decision"}</b>
              <span className="small muted">{r.decided_at ? fmtDateTime(r.decided_at) : "Waiting"}{r.reason ? " · " + r.reason : ""}</span></li>
          </ol>
          {r.checks && Object.keys(r.checks).length > 0 && <ul className="check-pills">{Object.entries(CHECKS).map(([k, l]) => <li key={k} className={"pill-" + r.checks[k]}>{r.checks[k] === "pass" ? "✓" : r.checks[k] === "manual" ? "!" : "✕"} {l}</li>)}</ul>}
        </div>))}
    </div>
  );
}

function Listings() {
  const { toast } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [msg, setMsg] = useState(null);
  const load = () => { setErr(null); api("GET", "/seller/properties").then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);
  async function status(p, s) {
    if (s === "published" && !p.cover_image_url && !confirm("This listing has no photos yet. Publish anyway?")) return;
    if ((s === "sold" || s === "rented") && !confirm(`Mark as ${s}? It will be hidden from buyers.`)) return;
    setMsg(null);
    try {
      await api("POST", `/seller/properties/${p.id}/status`, { status: s });
      toast(s === "published" ? "Published ✓ It now appears in search." : s === "draft" ? "Unpublished ✓ It is hidden from buyers." : "Updated ✓"); load();
    } catch (e) { setMsg((s === "published" ? "Not published. " : "Not saved. ") + friendlyError(e)); }
  }
  async function del(p) {
    if (!confirm("Permanently delete this listing and its enquiries/visits? This cannot be undone.")) return;
    try { await api("DELETE", `/seller/properties/${p.id}`); toast("Deleted"); load(); } catch (e) { setMsg(friendlyError(e)); }
  }
  if (err) return <Msg kind="err" text={"Couldn't load listings: " + err} onRetry={load} />;
  if (!rows) return <Spinner />;
  const active = rows.filter((p) => p.status === "published"), inactive = rows.filter((p) => p.status !== "published");
  const Row = ({ p }) => (
    <div className="row"><div className="info" style={{ display: "flex", gap: 12 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.cover_image_url || PLACEHOLDER} alt="" style={{ width: 96, height: 72, objectFit: "cover", borderRadius: 8 }} />
      <div><strong>{p.title}</strong><br /><span>{priceText(p)}</span> · <span className="muted small">{[p.locality, p.city].filter(Boolean).join(", ")}</span><br />
        <span className={`status st-${p.status}`}>{p.status === "draft" ? "draft (inactive)" : p.status}</span></div></div>
      <div className="btns">
        <Link className="btn btn-small btn-ghost" href={`/seller/preview/${p.id}`}>Preview</Link>
        <Link className="btn btn-small btn-ghost" href={`/seller/edit/${p.id}`}>Edit</Link>
        {p.status === "published"
          ? <><button className="btn btn-small" onClick={() => status(p, "draft")}>Unpublish</button>
            <button className="btn btn-small btn-ghost" onClick={() => status(p, p.listing_type === "rent" ? "rented" : "sold")}>Mark {p.listing_type === "rent" ? "rented" : "sold"}</button></>
          : <button className="btn btn-small" onClick={() => status(p, "published")}>{p.status === "draft" ? "Publish" : "Republish"}</button>}
        <button className="btn btn-small btn-danger" onClick={() => del(p)}>Delete</button>
      </div></div>
  );
  return (
    <>
      <Msg kind="err" text={msg} />
      <h3>Active ({active.length})</h3>{active.length ? active.map((p) => <Row key={p.id} p={p} />) : <p className="muted">No active listings.</p>}
      <h3 style={{ marginTop: 20 }}>Inactive — drafts, sold, rented ({inactive.length})</h3>{inactive.length ? inactive.map((p) => <Row key={p.id} p={p} />) : <p className="muted">None.</p>}
    </>
  );
}

function Contact({ v }) {
  if (!v) return <>From <strong>Unknown</strong></>;
  return <><strong>{v.name}</strong>{v.phone && ` · 📞 ${v.phone}`}{v.email && ` · ✉ ${v.email}`}</>;
}

function Enquiries() {
  const [rows, setRows] = useState(null), [err, setErr] = useState(null);
  const load = () => { setErr(null); api("GET", "/seller/inquiries").then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);
  if (err) return <Msg kind="err" text={"Couldn't load enquiries: " + err} onRetry={load} />;
  if (!rows) return <Spinner />;
  if (!rows.length) return <div className="empty">No enquiries yet.</div>;
  return rows.map((q) => (
    <div className="row" key={q.id}><div className="info">
      <strong>{q.properties ? <Link href={`/seller/preview/${q.properties.id}`}>{q.properties.title}</Link> : "Listing"}</strong>
      <span className="muted small"> · {fmtDateTime(q.created_at)}</span>
      <p style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{q.message}</p>
      <span className="small">From <Contact v={q.visitors} /></span></div></div>
  ));
}

function Visits() {
  const { toast } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [msg, setMsg] = useState(null), [resched, setResched] = useState(null);
  const load = () => { setErr(null); api("GET", "/seller/bookings").then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);
  async function update(id, patch) {
    setMsg(null);
    try { await api("PATCH", `/bookings/${id}`, patch); toast("Updated ✓"); load(); return null; }
    catch (e) { const t = e.code === "23505" ? "That time was just booked. Please pick another." : "Not saved. " + friendlyError(e); setMsg(t); return t; }
  }
  function act(b, a) {
    if (a === "rescheduled") return setResched(b);
    if (a === "declined" || a === "cancelled") {
      const note = prompt(a === "declined" ? "Reason for declining (optional, the visitor sees this):" : "Note for the visitor (optional):");
      if (note === null) return;
      return update(b.id, { status: a, seller_note: note.trim() || null });
    }
    update(b.id, { status: a });
  }
  if (err) return <Msg kind="err" text={"Couldn't load visits: " + err} onRetry={load} />;
  if (!rows) return <Spinner />;
  const Btn = ({ b, a, label, cls = "" }) => <button className={`btn btn-small ${cls}`} onClick={() => act(b, a)}>{label}</button>;
  return (
    <>
      <Msg kind="err" text={msg} />
      {!rows.length ? <div className="empty">No visit requests yet.</div> : rows.map((b) => (
        <div className="row" key={b.id}><div className="info">
          <strong>{b.properties ? b.properties.title : "Listing"}</strong><br />
          <span>{fmtDateTime(b.requested_time)} (IST)</span><VisitDetails b={b} /><br />
          <span className="small">Visitor: <Contact v={b.visitors} /></span>
          {b.seller_note && <><br /><span className="small muted">Your note: {b.seller_note}</span></>}
          {b.status === "rescheduled" && <><br /><span className="small">Waiting for the visitor to accept the new time.</span></>}<VisitHistory id={b.id} /></div>
          <div className="btns"><span className={`status st-${b.status}`}>{b.status}</span>
            {b.status === "requested" && <><Btn b={b} a="confirmed" label="Accept" /><Btn b={b} a="rescheduled" label="Reschedule" cls="btn-ghost" /><Btn b={b} a="declined" label="Decline" cls="btn-danger" /></>}
            {b.status === "confirmed" && <><Btn b={b} a="completed" label="Mark completed" /><Btn b={b} a="rescheduled" label="Reschedule" cls="btn-ghost" /><Btn b={b} a="cancelled" label="Cancel" cls="btn-danger" /></>}
            {b.status === "rescheduled" && <><Btn b={b} a="rescheduled" label="Reschedule again" cls="btn-ghost" /><Btn b={b} a="cancelled" label="Cancel" cls="btn-danger" /></>}
          </div></div>
      ))}
      {resched && <RescheduleModal b={resched} onClose={() => setResched(null)} update={update} />}
    </>
  );
}

function RescheduleModal({ b, onClose, update }) {
  const [iso, setIso] = useState(null), [note, setNote] = useState(""), [msg, setMsg] = useState(null), [reloadKey, setReloadKey] = useState(0);
  async function send() {
    if (!iso) { setMsg("Please pick a time slot."); return; }
    const err = await update(b.id, { status: "rescheduled", requested_time: iso, seller_note: note.trim() || null });
    if (!err) onClose(); else { setMsg(err); setIso(null); setReloadKey((k) => k + 1); }
  }
  return (
    <Modal title="Suggest a new time" onClose={onClose}>
      <SlotPicker propertyId={b.properties ? b.properties.id : b.property_id} value={iso} onChange={setIso} reloadKey={reloadKey} />
      <div className="field"><label>Note for the visitor (optional)</label><input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <Msg kind="err" text={msg} />
      <button className="btn" onClick={send}>Send new time</button>
    </Modal>
  );
}
