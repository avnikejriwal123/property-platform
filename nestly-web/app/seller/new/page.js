"use client";
import RequireLogin from "@/components/RequireLogin";
import ListingForm from "@/components/ListingForm";

export default function NewListingPage() {
  return <RequireLogin msg="Log in to use the seller side."><ListingForm /></RequireLogin>;
}
