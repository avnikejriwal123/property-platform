"use client";
// Small reusable pieces: message box, modal window, "Not provided".
import { useEffect } from "react";

// A coloured message. Pass onRetry to show a Retry button.
// Success messages are only ever shown AFTER the API says OK.
export function Msg({ kind = "info", text, onRetry }) {
  if (!text) return null;
  return (
    <div className={`msg msg-${kind}`}>
      {text} {onRetry && <button type="button" className="btn btn-small" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><h2 style={{ margin: 0 }}>{title}</h2><button className="x" aria-label="Close" onClick={onClose}>×</button></div>
        <div>{children}</div>
      </div>
    </div>
  );
}

// Shows "Not provided" for empty values (never invent details)
export function Val({ v, suffix = "" }) {
  if (v === null || v === undefined || v === "") return <span className="np">Not provided</span>;
  return <>{v}{suffix}</>;
}

// A small rangoli that draws itself while something loads
export const Spinner = ({ text = "Loading…" }) => (
  <div className="spinner" role="status" aria-label={text}>
    <svg className="rangoli" width="56" height="56" viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx="30" cy="30" rx="5" ry="14" transform={`rotate(${i * 45} 30 30) translate(0 -9)`} pathLength="1" style={{ animationDelay: i * 0.12 + "s" }} />)}
      <circle cx="30" cy="30" r="3" fill="var(--c-primary)" stroke="none" />
    </svg>
    <div className="small muted">{text}</div>
  </div>
);
