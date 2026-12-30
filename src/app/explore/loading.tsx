import { LoadingSkeleton } from "@/components/loading-skeleton";
import { defaultCity } from "@/lib/data";

export default function Loading() {
  return (
    <main id="main" className="page explore-page">
      <h1>Explore {defaultCity}</h1>
      <LoadingSkeleton label="Loading places" />
    </main>
  );
}
