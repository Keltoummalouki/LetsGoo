"use client";
import { availableToday, scheduleText } from "@/lib/deal-schedule";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { DealCard } from "@/components/deal-card";
import Link from "next/link";
import { Tag } from "lucide-react";
import { useCatalog } from "@/components/catalog-provider";
export default function Deals() {
  const { deals, places, loading } = useCatalog();
  const active = deals.filter((d) => availableToday(d)).flatMap((deal) => {
    const place = places.find((p) => p.id === deal.place_id && p.published);
    return place ? [{ deal, place }] : [];
  });
  return (
    <main id="main" className="page">
      <h1>Good plans. Better prices.</h1>
      <p className="page-intro">A little extra reason to get out there.</p>
      {loading ? (
        <LoadingSkeleton label="Loading offers" />
      ) : active.length ? (
        <div className="deal-list">
          {active.map(({ deal, place }) => (
            <div className="deal-item" key={deal.id}>
              <DealCard deal={deal} place={place} />
              <div className="deal-terms">
                {deal.description && <p>{deal.description}</p>}
                <p>
                  <strong>Conditions:</strong>{" "}
                  {deal.conditions || "Ask the venue for full conditions."}
                </p>
                <p>{scheduleText(deal)}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Tag size={36} aria-hidden="true" />
          <h2>Good things are on the way.</h2>
          <p>
            No active offers yet. In the meantime, discover places with free
            entry.
          </p>
          <Link className="button button-primary" href="/explore?entry=free">
            See free places
          </Link>
        </div>
      )}
    </main>
  );
}
