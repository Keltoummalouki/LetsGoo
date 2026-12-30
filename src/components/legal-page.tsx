import type { ReactNode } from "react";
import { legalReady, legalUpdated } from "@/lib/legal";

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main id="main" className="page legal-page">
      <h1>{title}</h1>
      <p className="page-intro">{intro}</p>
      {!legalReady && (
        <p className="demo-banner" role="note">
          This page is a draft. Details marked “to be confirmed” are still being
          completed.
        </p>
      )}
      {children}
      <p className="muted">Last updated: {legalUpdated}</p>
    </main>
  );
}
