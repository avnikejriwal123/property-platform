"use client";
import { useParams } from "next/navigation";
import PropertyView from "@/components/PropertyView";

export default function PropertyPage() {
  const { id } = useParams();
  return <PropertyView id={id} />;
}
