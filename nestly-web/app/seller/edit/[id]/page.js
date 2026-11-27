"use client";
import { useParams } from "next/navigation";
import RequireLogin from "@/components/RequireLogin";
import ListingForm from "@/components/ListingForm";

export default function EditListingPage() {
  const { id } = useParams();
  return <RequireLogin msg="Log in to use the seller side."><ListingForm editId={id} /></RequireLogin>;
}
