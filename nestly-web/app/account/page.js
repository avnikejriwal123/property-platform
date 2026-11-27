"use client";
// My account: name and phone (sellers see these only when you enquire or book with them).
import { useEffect, useState } from "react";
import RequireLogin from "@/components/RequireLogin";
import { useApp, defaultName } from "@/components/AppProvider";
import { Msg, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/format";

export default function AccountPage() {
  return <RequireLogin msg="Log in to see your account."><Account /></RequireLogin>;
}

function Account() {
  const { user } = useApp();
  const [form, setForm] = useState(null), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const load = () => {
    setMsg(null);
    api("GET", "/me").then(({ visitor, owner }) => {
      const r = visitor || owner;
      setForm({ name: r ? r.name : defaultName(user), phone: (r && r.phone) || "" });
    }).catch((e) => setMsg({ kind: "err", text: friendlyError(e), retry: true }));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(e) {
    e.preventDefault(); setBusy(true);
    try { await api("PATCH", "/me", form); setMsg({ kind: "ok", text: "Saved ✓" }); }
    catch (err) { setMsg({ kind: "err", text: "Not saved. " + friendlyError(err) }); }
    setBusy(false);
  }
  return (
    <div className="container" style={{ maxWidth: 520 }}><div className="card"><h2>My account</h2>
      {!form ? (msg ? <Msg kind="err" text={msg.text} onRetry={load} /> : <Spinner />) : <>
        <p className="muted small">Signed in as {user.email}. Sellers see your name and phone only when you enquire or book a visit with them.</p>
        <form onSubmit={save}>
          <div className="field"><label>Name</label><input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label>Phone</label><input placeholder="+91 98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          {msg && <Msg kind={msg.kind} text={msg.text} />}
          <button className="btn" type="submit" disabled={busy}>Save</button>
        </form></>}
    </div></div>
  );
}
