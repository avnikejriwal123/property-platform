"use client";
// My visits (as a buyer): see status, accept a new time the seller suggested, or cancel.
import { useEffect, useState } from "react";
import Link from "next/link";
import RequireLogin from "@/components/RequireLogin";
import { useApp } from "@/components/AppProvider";
import { Msg, Spinner } from "@/components/ui";
import { VisitDetails, VisitHistory } from "@/components/VisitInfo";
import { api } from "@/lib/api";
import { fmtDateTime, friendlyError } from "@/lib/format";

export default function VisitsPage() {
  return <RequireLogin msg="Log in to see your visits."><Visits /></RequireLogin>;
}

function Visits() {
  const { toast } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [actErr, setActErr] = useState(null), [busy, setBusy] = useState(null);
  const load = () => { setErr(null); api("GET", "/bookings/mine").then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, []);
  async function act(id, status) {
    if (status === "cancelled" && !confirm("Cancel this visit?")) return;
    setBusy(id); setActErr(null);
    try { await api("PATCH", `/bookings/${id}`, { status }); toast(status === "confirmed" ? "Visit confirmed ✓" : "Visit cancelled"); load(); }
    catch (e) { setActErr("Couldn't update: " + friendlyError(e)); }
    setBusy(null);
  }
  return (
    <div className="container"><h2>My visits</h2>
      {err ? <Msg kind="err" text={"Couldn't load visits: " + err} onRetry={load} /> : !rows ? <Spinner /> : !rows.length
        ? <div className="empty">No visits yet. Open a property and tap &quot;Schedule a Visit&quot;.</div>
        : <>{rows.map((b) => (
          <div className="row" key={b.id}><div className="info">
            <strong>{b.properties ? <Link href={`/property/${b.properties.id}`}>{b.properties.title}</Link> : "Listing no longer public"}</strong><br />
            <span>{fmtDateTime(b.requested_time)} (IST)</span><VisitDetails b={b} />
            {b.status === "rescheduled" && <><br /><span className="small">The seller suggested this new time. Accept it or cancel.</span></>}
            {b.seller_note && <><br /><span className="small muted">Seller note: {b.seller_note}</span></>}<VisitHistory id={b.id} /></div>
            <div className="btns"><span className={`status st-${b.status}`}>{b.status}</span>
              {b.status === "rescheduled" && <button className="btn btn-small" disabled={busy === b.id} onClick={() => act(b.id, "confirmed")}>Accept new time</button>}
              {["requested", "confirmed", "rescheduled"].includes(b.status) && <button className="btn btn-small btn-danger" disabled={busy === b.id} onClick={() => act(b.id, "cancelled")}>Cancel visit</button>}
            </div></div>
        ))}<Msg kind="err" text={actErr} onRetry={load} /></>}
    </div>
  );
}
