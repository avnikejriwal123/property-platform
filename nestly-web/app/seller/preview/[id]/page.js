"use client";
// The seller's preview of their own listing (works for drafts too).
import { useParams } from "next/navigation";
import RequireLogin from "@/components/RequireLogin";
import PropertyView from "@/components/PropertyView";

export default function PreviewPage() {
  const { id } = useParams();
  return <RequireLogin msg="Log in to use the seller side."><PropertyView id={id} /></RequireLogin>;
}
