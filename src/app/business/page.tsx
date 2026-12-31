import { Suspense } from "react";
import type { Metadata } from "next";
import { BusinessHome } from "@/components/business/business-home";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import "../admin/dashboard.css";
import "./business.css";

export const metadata: Metadata = {
  title: "For businesses — LetsGoo",
  description: "Run a place in Casablanca? Manage its LetsGoo page: photos, hours, prices and contact details.",
  alternates: { canonical: "/business" },
};

export default function BusinessPage() {
  return (
    <Suspense
      fallback={
        <main id="main" className="page">
          <LoadingSkeleton label="Loading your business" />
        </main>
      }
    >
      <BusinessHome />
    </Suspense>
  );
}
