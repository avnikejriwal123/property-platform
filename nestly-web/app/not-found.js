import Link from "next/link";

export default function NotFound() {
  return <div className="container empty"><h2>Page not found</h2><Link className="btn" href="/">Go home</Link></div>;
}
