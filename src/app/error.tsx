"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { reportProblem } from "@/lib/monitoring";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => void reportProblem(error), [error]);
  return (
    <main id="main" className="page">
      <div className="empty-state" role="alert">
        <h1>Something went wrong</h1>
        <p>This page could not be shown. Trying again often helps.</p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
