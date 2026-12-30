"use client";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useCatalog, useCatalogData } from "@/components/catalog-provider";
import { LoadProblem } from "@/components/loading-skeleton";
import { SignInLink } from "@/components/sign-in-link";
import { PagedList } from "@/components/paged-list";
import { PlaceCard } from "@/components/place-card";
export default function Saved() {
  const {
    saved,
    user,
    authLoading,
    savedLoading,
    accountError,
    retryAccount,
  } = useCatalog();
  const { data, loading, failed, retry } = useCatalogData(
    `saved:${[...saved].sort().join()}`,
    (catalog) => catalog.cards(saved),
  );
  // Keep the rest in place while a removed card is on its way out.
  const list = (data ?? []).filter((p) => saved.includes(p.id));
  return (
    <main id="main" className="page">
      <h1>Your next good days.</h1>
      <p className="page-intro">
        A little shortlist of places you’d love to go.
      </p>
      {(loading && !list.length) || authLoading || savedLoading ? (
        <p>Loading your shortlist…</p>
      ) : accountError ? (
        <div className="empty-state">
          <h2>Your shortlist couldn’t load.</h2>
          <p role="status">{accountError}</p>
          <button
            className="button button-primary"
            onClick={() => void retryAccount()}
          >
            Try again
          </button>
        </div>
      ) : failed ? (
        <LoadProblem what="your saved places" onRetry={retry} />
      ) : list.length ? (
        <PagedList items={list} path="/saved" noun="places">
          {(places) => (
            <div className="place-grid">
              {places.map((p) => (
                <PlaceCard key={p.id} place={p} />
              ))}
            </div>
          )}
        </PagedList>
      ) : (
        <div className="empty-state">
          <Heart size={35} />
          <h2>
            {user
              ? "Your shortlist is waiting."
              : "Keep a good idea for later."}
          </h2>
          <p>
            {user
              ? "Tap the heart on a place to save it here."
              : "Sign in to keep your favorite places together across devices."}
          </p>
          {user ? (
            <Link className="button button-primary" href="/explore">
              Discover places
            </Link>
          ) : (
            <SignInLink className="button button-primary">
              Sign in to save places
            </SignInLink>
          )}
        </div>
      )}
    </main>
  );
}
