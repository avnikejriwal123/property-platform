"use client";
// Shared app state: who is logged in, favourites, compare list, toast messages,
// and which database features exist (from /api/meta).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, api } from "@/lib/api";
import { sfx } from "@/lib/sound";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const COMPARE_KEY = "nestly_compare";

export function defaultName(user) {
  return (user && user.user_metadata && user.user_metadata.name) || ((user && user.email) || "User").split("@")[0];
}

// the intro says "Welcome back, <first name>" to returning logged-in visitors
function rememberName(u) { try { if (u) localStorage.setItem("aangan_name", defaultName(u).split(/[ .]/)[0].replace(/^./, (c) => c.toUpperCase())); else localStorage.removeItem("aangan_name"); } catch {} }

export default function AppProvider({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);          // true once we know if someone is logged in
  const [features, setFeatures] = useState({ stage1: false, panoramas: false, visits: false, tours: false });
  const [savedIds, setSavedIds] = useState(new Set());
  const [compare, setCompareState] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const timer = useRef(), timer2 = useRef();

  // toast(text, isError, { undo })  ->  fades out by itself; "Undo" only where it makes sense
  const toast = useCallback((text, isError = false, opts = {}) => {
    setToastMsg({ text, isError, undo: opts.undo, out: false });
    if (isError) sfx.error();
    clearTimeout(timer.current); clearTimeout(timer2.current);
    timer.current = setTimeout(() => setToastMsg((t) => t && { ...t, out: true }), opts.undo ? 5200 : 3600);
    timer2.current = setTimeout(() => setToastMsg(null), opts.undo ? 5600 : 4000);
  }, []);

  const loadSaved = useCallback(async (u) => {
    if (!u) { setSavedIds(new Set()); return; }
    try { setSavedIds(new Set((await api("GET", "/saved")).map((r) => r.property_id))); } catch (e) { console.warn(e); }
  }, []);

  useEffect(() => {
    api("GET", "/meta").then(setFeatures).catch(() => {});
    try { setCompareState(JSON.parse(localStorage.getItem(COMPARE_KEY) || "[]")); } catch {}
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session ? data.session.user : null;
      setUser(u); setReady(true); loadSaved(u); rememberName(u);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session ? session.user : null;
      // don't call Supabase directly inside this callback; do it on the next tick
      setTimeout(() => { setUser(u); setReady(true); loadSaved(u); rememberName(u); }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadSaved]);

  async function toggleSaved(id) {
    if (savedIds.has(id)) {
      await api("DELETE", `/saved/${id}`);
      setSavedIds((s) => { const n = new Set(s); n.delete(id); return n; }); return false;
    }
    await api("POST", `/saved/${id}`);
    setSavedIds((s) => new Set(s).add(id)); return true;
  }

  function setCompare(ids) {
    setCompareState(ids);
    try { localStorage.setItem(COMPARE_KEY, JSON.stringify(ids)); } catch {}
  }
  // returns true (added), false (removed) or null (list full)
  function toggleCompare(id) {
    if (compare.includes(id)) { setCompare(compare.filter((x) => x !== id)); return false; }
    if (compare.length >= 4) { toast("You can compare up to 4 properties. Remove one first.", true); return null; }
    setCompare([...compare, id]); return true;
  }

  // Send guests to the login page, then bring them back here afterwards.
  function requireLogin(msg = "Please log in first.") {
    if (user) return true;
    toast(msg);
    router.push("/login?next=" + encodeURIComponent(window.location.pathname + window.location.search));
    return false;
  }

  const value = { user, ready, features, savedIds, toggleSaved, reloadSaved: () => loadSaved(user), compare, setCompare, toggleCompare, toast, requireLogin };
  return (
    <Ctx.Provider value={value}>
      {children}
      {toastMsg && <div className={"toast" + (toastMsg.isError ? " err" : "") + (toastMsg.out ? " out" : "")} role="status" aria-live="polite"><span>{toastMsg.text}</span>{toastMsg.undo && <button className="toast-undo" onClick={() => { const u = toastMsg.undo; setToastMsg(null); u(); }}>Undo</button>}</div>}
    </Ctx.Provider>
  );
}
