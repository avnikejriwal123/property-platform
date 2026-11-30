"use client";
// Browse = search bar + "Filters" button + active-filter chips + sort + results grid.
// Every filter lives in the URL (so a search can be shared). Used by the home page and /search.
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApp } from "./AppProvider";
import { CardList, SkeletonCards } from "./PropertyCard";
import FilterPanel from "./FilterPanel";
import { Msg } from "./ui";
import EmptyState from "./EmptyState";
import { api, searchListings, toQuery } from "@/lib/api";
import { parseSearch } from "@/lib/searchParser";
import { DEMO_SEARCHES, matchDemo } from "@/lib/demoSearches";
import { sfx } from "@/lib/sound";
import { restoreScroll } from "./ScrollKeeper";
import { TYPE_LABEL, FURN_LABEL, inr, friendlyError } from "@/lib/format";

export const FILTER_KEYS = ["type", "q", "city", "locality", "location", "property_type", "category", "price_min", "price_max", "bedrooms", "bathrooms", "area_min", "furnishing", "available_by", "verified", "has_tour"];

// AI answer (edge-function names) -> the website's own filter names
function fromAi(a) {
  const f = {};
  if (a.listing_type) f.type = a.listing_type;
  ["city", "locality", "property_type", "furnishing", "price_min", "price_max"].forEach((k) => { if (a[k]) f[k] = a[k]; });
  if (a.bedrooms_min !== undefined) f.bedrooms = a.bedrooms_min === 0 ? "studio" : a.bedrooms_min >= 4 ? "4" : String(a.bedrooms_min);
  if (a.bathrooms_min) f.bathrooms = String(Math.min(a.bathrooms_min, 3));
  if (a.amenities && a.amenities.length) f.amenities = a.amenities;
  if (a.has_tour) f.has_tour = "1";
  return f;
}

// URL <-> filters
export function useBrowse() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [places, setPlaces] = useState([]), [thinking, setThinking] = useState(false);
  const pending = useRef(null);                       // the search we still have to report to analytics
  useEffect(() => { api("GET", "/places").then(setPlaces).catch(() => {}); }, []);
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ""]));
  f.amenities = params.get("amenities") ? params.get("amenities").split(",") : [];
  const sort = params.get("sort") || "recommended";
  const key = params.toString();
  const go = (filters, nextSort = sort) => router.push(pathname + "?" + toQuery({ ...filters, sort: nextSort === "recommended" ? "" : nextSort }), { scroll: false });

  // The search bar. The AI understands English, Hindi and Hinglish; if it is unavailable
  // (error, or the free daily limit is used up) the built-in parser (lib/searchParser.js) takes over.
  async function search(text, source = "text") {
    text = String(text || "").trim().slice(0, 300);
    if (!text) return;
    setThinking(true);
    let filters, nextSort;
    const demo = matchDemo(text);                       // the 4 "Try saying" sentences: stored filters, instant, no AI needed
    if (demo) filters = demo.filters;
    else try {
      const out = await api("POST", "/ai-search", { text });
      filters = fromAi(out.filters || {}); nextSort = out.filters && out.filters.sort;
    } catch {
      const parsed = parseSearch(text, places);
      ({ sort: nextSort, ...filters } = { ...parsed.filters }); if (parsed.rest) filters.q = parsed.rest;
    }
    pending.current = { text, filters: { ...filters, ...(nextSort ? { sort: nextSort } : {}) }, source };
    setThinking(false);
    go(filters, nextSort || "recommended");
  }
  // called by Browse once the results are in
  const report = (count) => {
    const p = pending.current; pending.current = null;
    if (p && p.source === "voice") sfx.voiceResult();
    if (p) api("POST", "/search-events", { text: p.text, filters: p.filters, source: p.source, count }).catch(() => {});
  };
  return { f, sort, key, places, go, search, thinking, report };
}

// ---- chips: one removable chip per active filter ----
function chipList(f) {
  const out = [], one = (k, label) => out.push({ id: k, label, clear: { [k]: "" } });
  if (f.type) one("type", f.type === "rent" ? "For rent" : "For sale");
  if (f.city) one("city", f.city);
  if (f.locality) one("locality", f.locality);
  if (f.location) one("location", f.location);
  if (f.property_type) one("property_type", TYPE_LABEL[f.property_type] || f.property_type);
  if (f.category) one("category", f.category === "luxury" ? "Luxury" : f.category === "studio" ? "Studio apartments" : "Flats");
  if (f.bedrooms) one("bedrooms", f.bedrooms === "studio" ? "Studio" : f.bedrooms === "4" ? "4+ BHK" : f.bedrooms + " BHK");
  if (f.bathrooms) one("bathrooms", f.bathrooms + "+ baths");
  if (f.price_min || f.price_max) {
    const lo = f.price_min && inr(f.price_min), hi = f.price_max && inr(f.price_max);
    out.push({ id: "price", label: lo && hi ? `${lo} – ${hi}` : hi ? `Under ${hi}` : `Above ${lo}`, clear: { price_min: "", price_max: "" } });
  }
  if (f.area_min) one("area_min", `${f.area_min}+ sq ft`);
  if (f.furnishing) one("furnishing", FURN_LABEL[f.furnishing] || f.furnishing);
  f.amenities.forEach((a) => out.push({ id: "am-" + a, label: a, clear: { amenities: f.amenities.filter((x) => x !== a) } }));
  if (f.has_tour) one("has_tour", "Virtual tour");
  if (f.verified) one("verified", "Verified owner");
  if (f.available_by) one("available_by", "Available by " + f.available_by);
  if (f.q) one("q", "“" + f.q + "”");
  return out;
}

// Search box with a microphone (browser speech recognition; audio is never recorded or stored)
export function SearchBar({ onSearch, thinking, big }) {
  const [text, setText] = useState(""), [lang, setLang] = useState("en-IN"), [supported, setSupported] = useState(null), [listening, setListening] = useState(false);
  const rec = useRef(null), heard = useRef("");
  useEffect(() => setSupported(!!(window.SpeechRecognition || window.webkitSpeechRecognition)), []);
  useEffect(() => () => rec.current && rec.current.abort(), []);

  function toggleMic() {
    if (listening) { rec.current && rec.current.stop(); return; }              // tap again = stop
    sfx.micStart();
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new R(); rec.current = r; heard.current = "";
    r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e) => { const t = [...e.results].map((x) => x[0].transcript).join(" ").trim(); heard.current = t; setText(t); };
    r.onerror = () => { heard.current = ""; };
    r.onend = () => { setListening(false); sfx.micStop(); const t = heard.current.trim(); if (t) { onSearch(t, "voice"); setText(""); } };
    setText(""); setListening(true);
    try { r.start(); } catch { setListening(false); }
  }
  return (
    <div className="searchwrap">
      <form className={"searchbar" + (big ? " big" : "")} role="search" onSubmit={(e) => { e.preventDefault(); if (listening) rec.current && rec.current.abort(); setListening(false); onSearch(text, "text"); setText(""); }}>
        <div className="sinput">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Search homes" placeholder={listening ? "Listening…" : 'Try "2BHK rent Bangalore"'} />
          {supported && <button type="button" className={"mic" + (listening ? " on" : "")} onClick={toggleMic} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Search by voice"}>
            {listening && <><i className="ring r1" /><i className="ring r2" /></>}<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2Z" /></svg></button>}
        </div>
        <button className="btn" type="submit" disabled={thinking}>{thinking ? "Searching…" : "Search"}</button>
      </form>
      {supported && <div className="voice-row">
        <span className="small muted" aria-live="polite">{listening ? (text ? <>Hearing: <b className="hindi">“{text}”</b></> : "Listening… tap the mic to stop") : "Speak or type, in English or Hindi"}</span>
        <span className="langs" role="group" aria-label="Voice language">
          <button type="button" className={lang === "en-IN" ? "on" : ""} aria-pressed={lang === "en-IN"} onClick={() => setLang("en-IN")} disabled={listening}>English</button>
          <button type="button" className={lang === "hi-IN" ? "on" : ""} aria-pressed={lang === "hi-IN"} onClick={() => setLang("hi-IN")} disabled={listening}>हिंदी</button>
        </span></div>}
      <div className="try" aria-label="Try saying">
        <span className="small muted">Try saying…</span>
        {DEMO_SEARCHES.map((d) => <button key={d.text} type="button" className="try-chip" disabled={thinking} onClick={() => { if (listening) rec.current && rec.current.abort(); setListening(false); setText(""); onSearch(d.text, "text"); }}>“{d.text}”</button>)}
      </div>
      {supported === false && <p className="small muted voice-row">Voice search works in Chrome, Edge and Safari.</p>}
    </div>
  );
}

// The number in "Showing N homes" counts gently up or down
function CountUp({ n }) {
  const [v, setV] = useState(n), from = useRef(n);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || from.current === n) { setV(n); from.current = n; return; }
    const a = from.current, t0 = performance.now(); let raf;
    const tick = (t) => { const k = Math.min(1, (t - t0) / 400), e = 1 - (1 - k) * (1 - k); setV(Math.round(a + (n - a) * e)); if (k < 1) raf = requestAnimationFrame(tick); else from.current = n; };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [n]);
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span>;
}

export default function Browse({ b, heading }) {
  const { f, sort, key, places, go, report } = b;
  const { features } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [open, setOpen] = useState(false);
  const btn = useRef(null);
  const [photos, setPhotos] = useState({}), [settled, setSettled] = useState(false);
  // While the "Welcome home" doors are still opening, don't BUILD the card grid (keeps the main thread free); fetching goes on meanwhile
  const [hold, setHold] = useState(false), [limit, setLimit] = useState(Infinity);
  useEffect(() => {
    if (!document.documentElement.classList.contains("intro-on")) return;
    setHold(true); setLimit(2);
    // once the doors are open, add the cards a few at a time (idle time), so the main thread is never blocked for long
    const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 200 }) : setTimeout(fn, 90));
    const open = () => { setHold(false); const more = () => setLimit((n) => { if (n >= 60) return Infinity; idle(more); return n + 2; }); idle(more); };
    window.addEventListener("aangan:intro-open", open, { once: true });
    return () => window.removeEventListener("aangan:intro-open", open);
  }, []);
  const [relaxed, setRelaxed] = useState(null);       // { rows, did: ["furnishing", "price +10%"] } when nothing matched exactly
  const load = () => { setErr(null); setRows(null); setRelaxed(null); setSettled(false); searchListings({ ...f, sort: sort === "recommended" ? "" : sort }).then((r) => { setRows(r); window.__aanganHomes = true; report(r.length); loadPhotos(r); if (!r.length) closest().catch((e) => console.error("closest failed", e)).finally(() => setSettled(true)); }).catch((e) => { window.__aanganHomes = true; setErr(friendlyError(e)); }); };
  const loadPhotos = (r) => { const ids = r.map((x) => x.id).slice(0, 60); if (ids.length) api("GET", "/properties/photos?ids=" + ids.join(",")).then((m) => setPhotos((o) => ({ ...o, ...m }))).catch(() => {}); };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Never an empty page: relax the filters one at a time (cumulatively) until some homes appear
  async function closest() {
    if (!chipList(f).length) return;
    const x = { ...f, amenities: [...f.amenities] }, did = [], mark = (label, drop) => { const i = did.findIndex((d) => d.startsWith(drop || label)); if (i >= 0) did.splice(i, 1); did.push(label); return true; };
    let near = null;                                    // client-side bedroom filter (±1)
    const n = f.bedrooms === "studio" ? 0 : Number(f.bedrooms);
    const price = Number(f.price_max) || 0;
    const steps = [
      () => x.amenities.length && (x.amenities = [], mark("amenities")),
      () => x.has_tour && (x.has_tour = "", mark("virtual tour")),
      () => x.furnishing && (x.furnishing = "", mark("furnishing")),
      () => x.available_by && (x.available_by = "", mark("available from")),
      () => price && (x.price_max = Math.ceil((price * 1.1) / 1000) * 1000, mark("price +10%", "price")),
      () => price && (x.price_max = Math.ceil((price * 1.25) / 1000) * 1000, mark("price +25%", "price")),
      () => f.bedrooms && (x.bedrooms = "", near = f.bedrooms === "4" ? (b) => b >= 3 : (b) => Math.abs(b - n) <= 1, mark("bedrooms ±1")),
      () => x.locality && (x.locality = "", mark("locality (showing the whole city)")),
      () => x.property_type && (x.property_type = "", mark("property type")),
      () => (x.city || x.price_max || x.price_min) && (x.city = "", x.price_max = "", x.price_min = "", mark("city and price")),
      () => x.type && (x.type = "", mark("buy/rent")),
    ];
    for (const step of steps) {
      if (!step()) continue;
      let got = await searchListings({ ...x, sort: sort === "recommended" ? "" : sort }).catch(() => []);
      if (near) got = got.filter((p) => near(p.bedrooms ?? 0));
      if (got.length) { setRelaxed({ rows: got, did: [...did] }); loadPhotos(got); return; }
    }
  }

  useEffect(() => { if (rows && rows.length && !hold) restoreScroll(); }, [rows, hold]);   // coming back with the Back button
  const chips = chipList(f);
  const prevChips = useRef(0);
  useEffect(() => { if (chips.length > prevChips.current) sfx.chip(); prevChips.current = chips.length; }, [chips.length]);   // a filter was added
  const place = f.locality ? [f.locality, f.city].filter(Boolean).join(", ") : f.city;
  const priceTxt = f.price_min && f.price_max ? ` between ${inr(f.price_min)} and ${inr(f.price_max)}` : f.price_max ? ` under ${inr(f.price_max)}` : f.price_min ? ` above ${inr(f.price_min)}` : "";
  // shown only when a search or filter is active, so the plain home page doesn't announce how many homes there are
  const line = rows && rows.length && chips.length ? <>Showing <CountUp n={rows.length} /> {rows.length === 1 ? "home" : "homes"}{f.type ? (f.type === "rent" ? " for rent" : " for sale") : ""}{place ? " in " + place : ""}{priceTxt}</> : null;

  return (
    <section className="browse" id="homes" aria-labelledby="homes-h">
      <div className="browse-head">
        <div>
          <h2 id="homes-h">{heading || "Homes"}</h2>
          {line && <p className="results-line" aria-live="polite">{line}</p>}
        </div>
        <div className="browse-tools">
          <button ref={btn} className="btn btn-ghost" onClick={() => setOpen(true)} aria-haspopup="dialog">Filters{chips.length > 0 && <span className="count">{chips.length}</span>}</button>
          <label className="sortbox">Sort
            <select value={sort} onChange={(e) => go(f, e.target.value)}>
              <option value="recommended">Recommended</option><option value="newest">Newest</option>
              <option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
            </select></label>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="chips" aria-label="Active filters">
          {chips.map((c, ci) => <button key={c.id} className="chip" style={{ "--ci": ci }} onClick={() => { sfx.chip(); go({ ...f, ...c.clear }); }} aria-label={`Remove filter: ${c.label}`}>{c.label} <span aria-hidden="true">×</span></button>)}
          <button className="chip-clear" onClick={() => go({})}>Clear all</button>
        </div>
      )}

      {err ? <EmptyState title="We couldn't load the homes just now" text={err}><button className="btn btn-small" onClick={load}>Try again</button></EmptyState>
        : !rows || hold ? <SkeletonCards />
        : rows.length ? <CardList rows={rows.slice(0, limit)} mode={f.type} photos={photos} /> : !relaxed && !chips.length ? <EmptyState title="No homes yet" text="New homes arrive often. Please check back soon." /> : chips.length && settled && !relaxed ? <EmptyState title="No homes match yet" text="Try removing a filter." /> : null}
      {rows && !rows.length && relaxed && <>
        <Msg kind="info" text={`No exact match. Here are the closest homes (we relaxed: ${relaxed.did.join(", ")}).`} />
        <CardList rows={relaxed.rows} mode={relaxed.rows.every((p) => p.listing_type === "rent") ? "rent" : f.type} photos={photos} />
      </>}

      {open && <FilterPanel f={f} places={places} features={features} onClose={() => { setOpen(false); btn.current && btn.current.focus(); }} onApply={(next) => { setOpen(false); go(next); }} />}
    </section>
  );
}
