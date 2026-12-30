import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found — LetsGoo" };

export default function NotFound() {
  return (
    <main id="main" className="page">
      <div className="empty-state">
        <h1>Page not found</h1>
        <p>The address may be wrong, or the page was moved or unpublished.</p>
        <Link className="button button-primary" href="/explore">
          Explore places
        </Link>
      </div>
    </main>
  );
}
