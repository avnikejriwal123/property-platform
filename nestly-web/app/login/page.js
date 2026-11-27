"use client";
// Log in / sign up. Login itself talks to Supabase Auth directly (that's what keeps you logged in).
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Msg, Spinner } from "@/components/ui";
import { supabase } from "@/lib/api";
import { friendlyError } from "@/lib/format";

export default function LoginPage() {
  return <Suspense fallback={<div className="container"><Spinner /></div>}><Login /></Suspense>;
}

function Login() {
  const { toast } = useApp();
  const router = useRouter(), params = useSearchParams();
  const next = params.get("next");
  const [mode, setMode] = useState("login"), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const email = form.email.trim(), password = form.password;
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name: form.name.trim() } } });
        if (error) throw error;
        if (!data.session) { setMsg({ kind: "info", text: "Account created. Check your email to confirm it, then log in." }); setBusy(false); return; }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      toast("Welcome!");
      router.push(next && next.startsWith("/") && !next.startsWith("//") && next !== "/login" ? next : "/");   // only go back to pages on this site
    } catch (err) { setMsg({ kind: "err", text: friendlyError(err) }); setBusy(false); }
  }
  return (
    <div className="container" style={{ maxWidth: 440 }}><div className="card">
      <h2>{mode === "login" ? "Log in" : "Create your account"}</h2>
      <p className="muted small">One account works for both buying/renting and selling.</p>
      <form onSubmit={submit}>
        {mode === "signup" && <div className="field"><label>Your name</label><input required maxLength={120} autoComplete="name" value={form.name} onChange={set("name")} /></div>}
        <div className="field"><label>Email</label><input type="email" required autoComplete="email" value={form.email} onChange={set("email")} /></div>
        <div className="field"><label>Password</label><input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={form.password} onChange={set("password")} /></div>
        {msg && <Msg kind={msg.kind} text={msg.text} />}
        <button className="btn" type="submit" style={{ width: "100%" }} disabled={busy}>{mode === "login" ? "Log in" : "Sign up"}</button>
      </form>
      <p className="center small">{mode === "login" ? "New here? " : "Already have an account? "}
        <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>{mode === "login" ? "Create an account" : "Log in"}</a></p>
    </div></div>
  );
}
