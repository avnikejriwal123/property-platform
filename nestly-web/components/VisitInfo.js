"use client";
// Visit details (type, guests, note) and a "History" toggle, shared by the buyer and seller pages.
import { useState } from "react";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";

export const VISIT_TYPE = { in_person: "In person", video: "Video call" };

export function VisitDetails({ b }) {
  if (!b.visit_type) return null;                                    // old database without the visits migration
  return <><br /><span className="small">{VISIT_TYPE[b.visit_type]} · {b.guests} {b.guests === 1 ? "guest" : "guests"}</span>
    {b.visitor_note && <><br /><span className="small muted">Note: {b.visitor_note}</span></>}</>;
}

export function VisitHistory({ id }) {
  const [rows, setRows] = useState(null), [open, setOpen] = useState(false), [err, setErr] = useState(null);
  async function toggle() {
    setOpen(!open);
    if (!rows) { try { setRows(await api("GET", `/bookings/${id}/events`)); } catch { setErr("Couldn't load history."); } }
  }
  return (
    <div className="small" style={{ marginTop: 4 }}>
      <button type="button" className="btn btn-small btn-ghost" onClick={toggle}>{open ? "Hide history" : "History"}</button>
      {open && (err ? <span> {err}</span> : !rows ? <span> Loading…</span> : (
        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{rows.map((e) => (
          <li key={e.id}>{fmtDateTime(e.created_at)} · {e.event} by {e.actor} · visit at {fmtDateTime(e.visit_time)}{e.note ? ` · “${e.note}”` : ""}</li>
        ))}</ul>))}
    </div>
  );
}
