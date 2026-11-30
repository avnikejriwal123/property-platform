"use client";
import { useParams } from "next/navigation";
import RequireLogin from "@/components/RequireLogin";
import ListingForm from "@/components/ListingForm";

export default function EditListingPage() {
  const { id } = useParams();
  return <RequireLogin msg="Log in to list and manage your properties."><ListingForm editId={id} /></RequireLogin>;
}
