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

export const Spinner = ({ text = "Loading…" }) => <div className="spinner">{text}</div>;
