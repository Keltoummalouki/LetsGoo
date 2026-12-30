"use client";
import { scheduleText } from "@/lib/deal-schedule";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PagedList } from "@/components/paged-list";
import { DealCard } from "@/components/deal-card";
import Link from "next/link";
import { Tag } from "lucide-react";
import { useCatalogData } from "@/components/catalog-provider";
export default function Deals() {
  const {
    data: active = [],
    loading,
    failed,
    retry,
  } = useCatalogData("offers", (catalog) => catalog.offers());
  return (
    <main id="main" className="page">
      <h1>Good plans. Better prices.</h1>
      <p className="page-intro">A little extra reason to get out there.</p>
      {failed ? (
        <LoadProblem what="the offers" onRetry={retry} />
      ) : loading && !active.length ? (
        <LoadingSkeleton label="Loading offers" />
      ) : active.length ? (
        <PagedList items={active} path="/deals" noun="offers">
          {(offers) => (
            <div className="deal-list">
              {offers.map(({ deal, place }) => (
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
          )}
        </PagedList>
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
