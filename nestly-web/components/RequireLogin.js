"use client";
// Wrap a page that needs a logged-in user. Guests are sent to the login page.
import { useEffect } from "react";
import { useApp } from "./AppProvider";
import { Spinner } from "./ui";

export default function RequireLogin({ msg, children }) {
  const { user, ready, requireLogin } = useApp();
  useEffect(() => { if (ready && !user) requireLogin(msg); }, [ready, user]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready || !user) return <div className="container"><Spinner /></div>;
  return children;
}
