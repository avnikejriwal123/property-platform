"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { VerifyBadge } from "@/components/PropertyCard";
import { featureName } from "@/components/explore";
import { Msg, Spinner, Val } from "@/components/ui";
import { getByIds } from "@/lib/api";
import { inr, priceText, TYPE_LABEL, FURN_LABEL, configText, fmtDate, friendlyError } from "@/lib/format";

export default function ComparePage() {
  const { compare, setCompare, toggleCompare } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null);
  const key = compare.join(",");
  const load = async () => {
    setErr(null);
    try {
      const data = await getByIds(compare);
      const list = compare.map((i) => data.find((r) => r.id === i)).filter(Boolean);
      if (list.length !== compare.length) setCompare(list.map((r) => r.id));         // drop listings that were unpublished
      setRows(list);
    } catch (e) { setErr(friendlyError(e)); }
  };
  useEffect(() => { load(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!compare.length) return <div className="container"><h2>Compare properties</h2><div className="empty">Nothing to compare yet. Tick &quot;Compare&quot; on up to 4 properties. <br /><Link className="btn" href="/">Browse properties</Link></div></div>;
  if (err) return <div className="container"><h2>Compare properties</h2><Msg kind="err" text={"Couldn't load comparison: " + err} onRetry={load} /></div>;
  if (!rows) return <div className="container"><h2>Compare properties</h2><Spinner /></div>;

  // gently highlight the best value in a row (lowest price, biggest area, most bedrooms/bathrooms/parking)
  const best = (get, lowest) => { const vals = rows.map(get).filter((v) => v != null && v !== "" && !isNaN(Number(v))).map(Number); if (vals.length < 2) return null; return lowest ? Math.min(...vals) : Math.max(...vals); };
  const Line = ({ label, fn, get, lowest }) => { const b = get ? best(get, lowest) : null; return <tr><th className="rowhead">{label}</th>{rows.map((r) => <td key={r.id} className={b !== null && Number(get(r)) === b ? "best" : ""}>{fn(r)}{b !== null && Number(get(r)) === b && <span className="best-tag">best</span>}</td>)}</tr>; };
  return (
    <div className="container"><h2>Compare properties</h2>
      <div className="table-wrap"><table><tbody>
        <tr><th className="rowhead"></th>{rows.map((r) => <th key={r.id}><Link href={`/property/${r.id}`}>{r.title}</Link><br />
          <button className="btn btn-small btn-ghost" style={{ marginTop: 6 }} onClick={() => toggleCompare(r.id)}>Remove</button></th>)}</tr>
        <Line label="Price" get={(r) => r.price} lowest fn={(r) => <strong>{priceText(r)}</strong>} />
        <Line label="Type" fn={(r) => <Val v={TYPE_LABEL[r.property_type]} />} />
        <Line label="Configuration" fn={(r) => <Val v={configText(r)} />} />
        <Line label="Verification" fn={(r) => (r.verification_status ? <VerifyBadge p={r} /> : <Val v={null} />)} />
        <Line label="Bedrooms" get={(r) => r.bedrooms} fn={(r) => <Val v={r.bedrooms} />} />
        <Line label="Bathrooms" get={(r) => r.bathrooms} fn={(r) => <Val v={r.bathrooms} />} />
        <Line label="Area" get={(r) => r.area_sqft} fn={(r) => <Val v={r.area_sqft ? Number(r.area_sqft).toLocaleString("en-IN") : null} suffix=" sq ft" />} />
        <Line label="Locality" fn={(r) => <Val v={[r.locality, r.city].filter(Boolean).join(", ")} />} />
        <Line label="Furnishing" fn={(r) => <Val v={FURN_LABEL[r.furnishing]} />} />
        <Line label="Available from" fn={(r) => <Val v={fmtDate(r.available_from)} />} />
        <Line label="Parking spots" get={(r) => r.parking_spots} fn={(r) => <Val v={r.parking_spots} />} />
        <Line label="Amenities" fn={(r) => <Val v={(r.amenities || []).join(", ")} />} />
        <Line label="Features" fn={(r) => <Val v={(r.highlights || []).map(featureName).join(", ")} />} />
        <Line label="Security deposit" get={(r) => r.security_deposit} lowest fn={(r) => (r.security_deposit != null ? inr(r.security_deposit) : <Val v={null} />)} />
        <Line label="Maintenance" get={(r) => r.maintenance_monthly} lowest fn={(r) => (r.maintenance_monthly != null ? inr(r.maintenance_monthly) + "/month" : <Val v={null} />)} />
      </tbody></table></div>
      <p><button className="btn btn-ghost" onClick={() => setCompare([])}>Clear all</button></p>
    </div>
  );
}
