"use client";
import { useEffect } from "react";
import { reportProblem } from "@/lib/monitoring";

// Replaces the whole layout, so it cannot rely on the site's styles.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => void reportProblem(error), [error]);
  return (
    <html lang="en">
      <body
        style={{ fontFamily: "system-ui, sans-serif", padding: "15vh 24px", textAlign: "center" }}
      >
        <title>Something went wrong — LetsGoo</title>
        <h1>Something went wrong</h1>
        <p>LetsGoo could not load. Please reload the page.</p>
        <button
          style={{ minHeight: 44, padding: "0 20px", fontSize: 16 }}
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </body>
    </html>
  );
}
