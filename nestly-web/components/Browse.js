"use client";
// Browse = search bar + "Filters" button + active-filter chips + sort + results grid.
// Every filter lives in the URL (so a search can be shared). Used by the home page and /search.
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApp } from "./AppProvider";
import { CardList, SkeletonCards } from "./PropertyCard";
import FilterPanel from "./FilterPanel";
import { Msg } from "./ui";
import { api, searchListings, toQuery } from "@/lib/api";
import { parseSearch } from "@/lib/searchParser";
import { TYPE_LABEL, FURN_LABEL, inr, friendlyError } from "@/lib/format";

export const FILTER_KEYS = ["type", "q", "city", "locality", "location", "property_type", "category", "price_min", "price_max", "bedrooms", "bathrooms", "area_min", "furnishing", "available_by", "verified", "has_tour"];

// URL <-> filters
export function useBrowse() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [places, setPlaces] = useState([]);
  useEffect(() => { api("GET", "/places").then(setPlaces).catch(() => {}); }, []);
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ""]));
  f.amenities = params.get("amenities") ? params.get("amenities").split(",") : [];
  const sort = params.get("sort") || "recommended";
  const key = params.toString();
  const go = (filters, nextSort = sort) => router.push(pathname + "?" + toQuery({ ...filters, sort: nextSort === "recommended" ? "" : nextSort }), { scroll: false });
  // The search bar: understand the typed text, add it to the current filters
  const search = (text) => {
    const { filters, rest } = parseSearch(text, places);
    go({ ...f, ...filters, q: rest });
  };
  return { f, sort, key, places, go, search };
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

export function SearchBar({ initial = "", onSearch, big }) {
  const [text, setText] = useState(initial);
  return (
    <form className={"searchbar" + (big ? " big" : "")} role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text); setText(""); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Search homes" placeholder='Try "2BHK rent Bangalore"' />
      <button className="btn" type="submit">Search</button>
    </form>
  );
}

export default function Browse({ b, heading }) {
  const { f, sort, key, places, go } = b;
  const { features } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [open, setOpen] = useState(false);
  const btn = useRef(null);
  const load = () => { setErr(null); setRows(null); searchListings({ ...f, sort: sort === "recommended" ? "" : sort }).then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const chips = chipList(f);
  const place = f.locality ? [f.locality, f.city].filter(Boolean).join(", ") : f.city;
  const line = rows ? `${rows.length} ${rows.length === 1 ? "home" : "homes"}${f.type ? (f.type === "rent" ? " for rent" : " for sale") : ""}${place ? " in " + place : ""}` : "";

  return (
    <section className="browse" id="homes" aria-labelledby="homes-h">
      <div className="browse-head">
        <div>
          <h2 id="homes-h">{heading || "Homes"}</h2>
          <p className="results-line" aria-live="polite">{err ? "" : rows ? line : "Finding homes…"}</p>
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
          {chips.map((c) => <button key={c.id} className="chip" onClick={() => go({ ...f, ...c.clear })} aria-label={`Remove filter: ${c.label}`}>{c.label} <span aria-hidden="true">×</span></button>)}
          <button className="chip-clear" onClick={() => go({})}>Clear all</button>
        </div>
      )}

      {err ? <Msg kind="err" text={"We couldn't load the homes just now. " + err} onRetry={load} />
        : !rows ? <SkeletonCards />
        : <CardList rows={rows} mode={f.type} empty="No homes match yet. Try removing a filter." />}

      {open && <FilterPanel f={f} places={places} features={features} onClose={() => { setOpen(false); btn.current && btn.current.focus(); }} onApply={(next) => { setOpen(false); go(next); }} />}
    </section>
  );
}
