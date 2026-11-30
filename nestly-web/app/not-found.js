import Link from "next/link";
import EmptyState from "@/components/EmptyState";

export default function NotFound() {
  return <div className="container"><EmptyState title="We couldn't find that page" text="It may have moved. Let's get you back home."><Link className="btn" href="/">Go home</Link></EmptyState></div>;
}
