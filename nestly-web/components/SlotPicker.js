"use client";
// Date box + 30-minute slot buttons (India time). Taken times are greyed out.
import { useEffect, useState } from "react";
import { api, buildSlots } from "@/lib/api";
import { todayIST, addDaysIST, friendlyError } from "@/lib/format";
import { Msg } from "./ui";

// `reloadKey`: change it to re-check taken times (e.g. after "That time was just booked").
export default function SlotPicker({ propertyId, value, onChange, reloadKey = 0 }) {
  const [date, setDate] = useState(addDaysIST(1));
  const [booked, setBooked] = useState(new Set());
  const [err, setErr] = useState(null);
  const load = () => {
    setErr(null);
    api("GET", `/properties/${propertyId}/booked-slots`)
      .then((times) => setBooked(new Set(times.map((t) => new Date(t).getTime()))))
      .catch((e) => setErr("Couldn't check taken times: " + friendlyError(e)));
  };
  useEffect(load, [propertyId, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="field"><label>Date</label>
        <input type="date" min={todayIST()} max={addDaysIST(60)} value={date} onChange={(e) => { setDate(e.target.value); onChange(null); }} /></div>
      <div className="slots">
        {buildSlots(date).map((s) => {
          const t = new Date(s.iso).getTime(), off = t <= Date.now() || booked.has(t);
          return <button type="button" key={s.iso} className={"slot" + (value === s.iso ? " on" : "")} disabled={off} onClick={() => onChange(s.iso)}>{s.label}</button>;
        })}
      </div>
      <div className="small muted">Times are India time (IST). Greyed-out times are already taken.</div>
      <Msg kind="err" text={err} onRetry={load} />
    </>
  );
}
