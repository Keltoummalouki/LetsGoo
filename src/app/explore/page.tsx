import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreView } from "@/components/explore-view";
import { LoadingSkeleton } from "@/components/loading-skeleton";
export const metadata: Metadata = {
  title: "Explore Casablanca — LetsGoo",
  description:
    "Search Casablanca places by category, neighborhood, budget and company.",
};
export default function ExplorePage() {
  return (
    <main id="main" className="page explore-page">
      <h1>Explore Casablanca</h1>
      <Suspense fallback={<LoadingSkeleton label="Loading places" />}>
        <ExploreView />
      </Suspense>
    </main>
  );
}
