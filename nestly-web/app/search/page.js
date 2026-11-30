"use client";
// Search results with filters. All filters live in the URL, so results can be shared/bookmarked.
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { CardList } from "@/components/PropertyCard";
import { Msg, Spinner } from "@/components/ui";
import { searchListings, toQuery } from "@/lib/api";
import { TYPE_LABEL, FURN_LABEL, friendlyError } from "@/lib/format";

const FILTER_AM = ["parking", "balcony", "lift", "swimming pool", "gym", "security", "pet friendly", "power backup", "garden", "clubhouse"];
const KEYS = ["type", "q", "location", "property_type", "category", "price_min", "price_max", "bedrooms", "bathrooms", "area_min", "furnishing", "available_by", "verified", "has_tour", "sort"];

export default function SearchPage() {
  return <Suspense fallback={<div className="container"><Spinner /></div>}><Search /></Suspense>;
}

function Search() {
  const { features } = useApp();
  const router = useRouter(), params = useSearchParams();
  const f = Object.fromEntries(KEYS.map((k) => [k, params.get(k) || ""]));
  f.amenities = params.get("amenities") ? params.get("amenities").split(",") : [];
  f.sort = f.sort || "newest";
  const key = params.toString();

  const [draft, setDraft] = useState(f);                   // filter form values before "Apply"
  const [rows, setRows] = useState(null), [err, setErr] = useState(null);
  const load = () => { setErr(null); setRows(null); searchListings(f).then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(() => { setDraft(f); load(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (obj) => router.push("/search?" + toQuery(obj));
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.type === "checkbox" ? (e.target.checked ? "1" : "") : e.target.value });
  const toggleAm = (a) => setDraft({ ...draft, amenities: draft.amenities.includes(a) ? draft.amenities.filter((x) => x !== a) : [...draft.amenities, a] });
  const budgetLabel = f.type === "sale" ? "Purchase budget (₹)" : f.type === "rent" ? "Rent budget (₹ per month)" : "Budget (₹)";

  return (
    <div className="container">
      <form className="searchbar" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); go({ ...f, type: draft.type, q: draft.q.trim() }); }}>
        <select style={{ flex: "0 0 130px" }} aria-label="Buy or rent" value={draft.type} onChange={set("type")}>
          <option value="">Buy or rent</option><option value="sale">Buy</option><option value="rent">Rent</option></select>
        <input value={draft.q} onChange={set("q")} placeholder='Search e.g. "2BHK in Indiranagar" or "furnished studio"' />
        <button className="btn" type="submit">Search</button>
      </form>
      <div className="layout">
        <aside className="filters card"><h3>Filters</h3>
          <form onSubmit={(e) => { e.preventDefault(); go(draft); }}>
            {features.stage1 && <div className="field"><label>Category</label><select value={draft.category} onChange={set("category")}>
              <option value="">Any</option><option value="flat">Flats</option><option value="studio">Studio apartments</option><option value="luxury">Luxury apartments</option></select></div>}
            <div className="field"><label>Configuration</label><select value={draft.bedrooms} onChange={set("bedrooms")}>
              <option value="">Any</option><option value="studio">Studio</option>
              {["1", "2", "3", "4"].map((n) => <option key={n} value={n}>{n === "4" ? "4+ BHK" : n + " BHK"}</option>)}</select></div>
            <div className="field"><label>Location (city or locality)</label><input value={draft.location} onChange={set("location")} placeholder="e.g. Koramangala" /></div>
            <div className="field"><label>Property type</label><select value={draft.property_type} onChange={set("property_type")}>
              <option value="">Any</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <label>{budgetLabel}</label>
            <div className="grid2">
              <div className="field"><input type="number" min="0" placeholder="Min" aria-label="Minimum" value={draft.price_min} onChange={set("price_min")} /></div>
              <div className="field"><input type="number" min="0" placeholder="Max" aria-label="Maximum" value={draft.price_max} onChange={set("price_max")} /></div>
            </div>
            <div className="grid2">
              <div className="field"><label>Bathrooms (min)</label><select value={draft.bathrooms} onChange={set("bathrooms")}><option value="">Any</option>
                {["1", "2", "3"].map((n) => <option key={n} value={n}>{n}+</option>)}</select></div>
              <div className="field"><label>Min area (sq ft)</label><input type="number" min="0" value={draft.area_min} onChange={set("area_min")} /></div>
            </div>
            <div className="field"><label>Furnishing</label><select value={draft.furnishing} onChange={set("furnishing")}><option value="">Any</option>
              {Object.entries(FURN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label>Amenities (must have all)</label><div className="checks">
              {FILTER_AM.map((a) => <label key={a}><input type="checkbox" checked={draft.amenities.includes(a)} onChange={() => toggleAm(a)} /> {a}</label>)}</div></div>
            <div className="field"><label>Available by (rentals)</label><input type="date" value={draft.available_by} onChange={set("available_by")} /></div>
            {features.stage1 && <div className="field"><label className="inline"><input type="checkbox" checked={!!draft.verified} onChange={set("verified")} /> Verified listings only</label></div>}
            {features.tours && <div className="field"><label className="inline"><input type="checkbox" checked={!!draft.has_tour} onChange={set("has_tour")} /> Has virtual tour</label></div>}
            <button className="btn" type="submit" style={{ width: "100%" }}>Apply filters</button>
            <button className="btn btn-ghost" type="button" style={{ width: "100%", marginTop: 8 }} onClick={() => go({ type: f.type, q: f.q })}>Clear</button>
          </form>
        </aside>
        <section>
          <div className="results-head"><strong>{rows ? `${rows.length} ${rows.length === 1 ? "property" : "properties"} found` : err ? "" : "Searching…"}</strong>
            <label style={{ margin: 0 }}>Sort: <select style={{ width: "auto" }} value={f.sort} onChange={(e) => go({ ...f, sort: e.target.value })}>
              <option value="newest">Newest listings</option><option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>{features.stage1 && <option value="popular">Most popular</option>}
              <option value="area_desc">Area: largest to smallest</option></select></label></div>
          {err ? <Msg kind="err" text={"Couldn't search: " + err} onRetry={load} /> : !rows ? <Spinner /> : <CardList rows={rows} mode={f.type} empty="No properties match. Try removing a filter." />}
        </section>
      </div>
    </div>
  );
}
