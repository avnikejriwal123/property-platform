"use client";
import { useEffect, useState } from "react";
import RequireLogin from "@/components/RequireLogin";
import { CardList } from "@/components/PropertyCard";
import { useApp } from "@/components/AppProvider";
import { Msg, Spinner } from "@/components/ui";
import { api, getByIds } from "@/lib/api";
import { friendlyError } from "@/lib/format";

export default function FavouritesPage() {
  return <RequireLogin msg="Log in to see your favourites."><Favourites /></RequireLogin>;
}

function Favourites() {
  const { savedIds } = useApp();
  const [rows, setRows] = useState(null), [err, setErr] = useState(null);
  const load = async () => {
    setErr(null);
    try {
      const ids = (await api("GET", "/saved")).map((r) => r.property_id);
      const found = await getByIds(ids);
      setRows(ids.map((i) => found.find((r) => r.id === i)).filter(Boolean));        // newest saved first
    } catch (e) { setErr(friendlyError(e)); }
  };
  useEffect(() => { load(); }, []);
  const shown = rows ? rows.filter((r) => savedIds.has(r.id)) : null;              // un-hearted ones disappear
  return (
    <div className="container"><h2>My favourites</h2>
      {err ? <Msg kind="err" text={"Couldn't load favourites: " + err} onRetry={load} /> : !shown ? <Spinner /> : <CardList rows={shown} empty="No favourites yet. Tap the ♡ on a property to save it." />}
    </div>
  );
}
