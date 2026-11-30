"use client";
// The slide-in Filters panel. Nothing changes on the page until "Show homes" is pressed.
import { useEffect, useRef, useState } from "react";
import { TYPE_LABEL, FURN_LABEL, AMENITIES, inr } from "@/lib/format";
import { parseMoney } from "@/lib/searchParser";

const BEDS = [["", "Any"], ["studio", "Studio"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4+"]];
const BATHS = [["", "Any"], ["1", "1+"], ["2", "2+"], ["3", "3+"]];

// a row of big, tappable choices (a radio group)
function Choice({ label, value, options, onChange }) {
  return (
    <fieldset className="fp-group"><legend>{label}</legend>
      <div className="choices">{options.map(([v, t]) => (
        <button key={v || "any"} type="button" role="radio" aria-checked={value === v} className={"choice" + (value === v ? " on" : "")} onClick={() => onChange(v)}>{t}</button>
      ))}</div>
    </fieldset>
  );
}

function Money({ label, value, onChange }) {
  const n = value.trim() ? parseMoney(value) : null;
  return (
    <div className="field"><label>{label}
      <input inputMode="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="e.g. 50k or 1.5 crore" />
    </label>
    <div className="small muted fp-hint" aria-live="polite">{!value.trim() ? "" : n ? "= " + inr(n) : "Try 50000, 50k, 80 lakh or 1.5 crore"}</div></div>
  );
}

export default function FilterPanel({ f, places, features, onClose, onApply }) {
  const [d, setD] = useState({ ...f, price_min: f.price_min ? String(f.price_min) : "", price_max: f.price_max ? String(f.price_max) : "" });
  const ref = useRef(null);
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  const cities = [...new Set(places.map((p) => p.city))].sort();
  const localities = [...new Set(places.filter((p) => !d.city || p.city === d.city).map((p) => p.locality).filter(Boolean))].sort();

  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    ref.current && ref.current.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {                       // keep keyboard focus inside the panel
        const els = ref.current.querySelectorAll("button, input, select, a[href]");
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const apply = () => {
    const lo = d.price_min.trim() ? parseMoney(d.price_min) : null, hi = d.price_max.trim() ? parseMoney(d.price_max) : null;
    onApply({ ...d, price_min: lo || "", price_max: hi || "" });
  };
  const toggleAm = (a) => setD((x) => ({ ...x, amenities: x.amenities.includes(a) ? x.amenities.filter((y) => y !== a) : [...x.amenities, a] }));

  return (
    <div className="fp-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="fp" role="dialog" aria-modal="true" aria-labelledby="fp-title" tabIndex={-1} ref={ref}>
        <div className="fp-head"><h2 id="fp-title">Filters</h2><button className="x" aria-label="Close filters" onClick={onClose}>×</button></div>
        <div className="fp-body">
          <Choice label="I want to" value={d.type} onChange={set("type")} options={[["", "Any"], ["sale", "Buy"], ["rent", "Rent"]]} />

          <div className="grid2">
            <div className="field"><label>City<select value={d.city} onChange={(e) => setD({ ...d, city: e.target.value, locality: "" })}>
              <option value="">Any city</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}</select></label></div>
            <div className="field"><label>Locality<select value={d.locality} onChange={(e) => set("locality")(e.target.value)}>
              <option value="">Any locality</option>{localities.map((c) => <option key={c} value={c}>{c}</option>)}</select></label></div>
          </div>

          <div className="field"><label>Property type<select value={d.property_type} onChange={(e) => set("property_type")(e.target.value)}>
            <option value="">Any type</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>

          <fieldset className="fp-group"><legend>Price (₹){d.type === "rent" ? " per month" : ""}</legend>
            <div className="grid2"><Money label="Minimum" value={d.price_min} onChange={set("price_min")} /><Money label="Maximum" value={d.price_max} onChange={set("price_max")} /></div>
            {!d.type && (d.price_min || d.price_max) && <p className="small muted" style={{ margin: 0 }}>Tip: choose Buy or Rent above so the price means the right thing.</p>}
          </fieldset>

          <Choice label="Bedrooms" value={d.bedrooms} onChange={set("bedrooms")} options={BEDS} />
          <Choice label="Bathrooms" value={d.bathrooms} onChange={set("bathrooms")} options={BATHS} />

          <div className="field"><label>Furnishing<select value={d.furnishing} onChange={(e) => set("furnishing")(e.target.value)}>
            <option value="">Any</option>{Object.entries(FURN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>

          <fieldset className="fp-group"><legend>Amenities (must have all)</legend>
            <div className="checks">{AMENITIES.map((a) => <label key={a} className="check"><input type="checkbox" checked={d.amenities.includes(a)} onChange={() => toggleAm(a)} /> {a}</label>)}</div></fieldset>

          {features.tours && <label className="check"><input type="checkbox" checked={!!d.has_tour} onChange={(e) => set("has_tour")(e.target.checked ? "1" : "")} /> Has a virtual tour</label>}
          <div className="field" style={{ marginTop: 14 }}><label>Available from<input type="date" value={d.available_by} onChange={(e) => set("available_by")(e.target.value)} /></label>
            <div className="small muted fp-hint">Shows homes that are free by this date.</div></div>
        </div>
        <div className="fp-foot">
          <button className="btn" onClick={apply}>Show homes</button>
          <button className="btn-quiet" onClick={() => onApply({})}>Clear all</button>
        </div>
      </aside>
    </div>
  );
}
