"use client";
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Tag } from "lucide-react";
import { useCatalog } from "@/components/catalog-provider";
import { HomeHero } from "@/components/home-hero";
import { CardSkeletons, PlaceCard } from "@/components/place-card";
import { DealCard } from "@/components/deal-card";
import { Sparks } from "@/components/sparks";
import { categoryOrder, categoryStyle } from "@/components/category-icon";
import { byPopularity, exploreHref, ratingsByPlace } from "@/lib/discovery";
import { availableToday } from "@/lib/deal-schedule";

function SectionHeading({
  id,
  title,
  href,
}: {
  id: string;
  title: string;
  href: string;
}) {
  return (
    <div className="section-heading">
      <h2 id={id}>{title}</h2>
      <Link href={href} aria-label={`See all: ${title}`}>
        See all <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
export default function Home() {
  const { places, reviews, deals, demo, loading } = useCatalog();
  const { categories, popular, weekend, offers, free } = useMemo(() => {
    const published = places.filter((p) => p.published);
    const ranked = byPopularity(published, ratingsByPlace(reviews));
    const popular = ranked.slice(0, 3);
    const rest = ranked.slice(3);
    // Weekend picks favor outings that work with company.
    const social = (p: (typeof rest)[number]) =>
      ["Friends", "Family", "Couple"].some((a) => p.audience.includes(a));
    return {
      categories: [
        ...new Set([...categoryOrder, ...published.map((p) => p.category)]),
      ],
      popular,
      weekend: rest.filter(social).slice(0, 4),
      offers: deals
        .filter((d) => availableToday(d))
        .flatMap((deal) => {
          const place = published.find((p) => p.id === deal.place_id);
          return place ? [{ deal, place }] : [];
        })
        .slice(0, 2),
      free: rest.filter((p) => p.price === 0).slice(0, 2),
    };
  }, [places, reviews, deals]);
  const hasOffers = offers.length > 0;
  return (
    <main id="main" className="home">
      <HomeHero />
      <nav className="tiles" aria-label="Browse by category">
        {categories.map((name) => {
          const { Icon, tone, short } = categoryStyle(name);
          return (
            <Link
              key={name}
              className={`tile tone-${tone}`}
              href={exploreHref({ category: name })}
              aria-label={name}
            >
              <span className="tile-icon">
                <Icon size={30} strokeWidth={1.9} />
              </span>
              <span className="tile-short">{short ?? name}</span>
              <span className="tile-full">{name}</span>
            </Link>
          );
        })}
        <Link className="tile tone-rose tile-deals" href="/deals">
          <span className="tile-icon">
            <Tag size={30} strokeWidth={1.9} />
          </span>
          <span>Deals</span>
        </Link>
      </nav>
      {demo && !loading && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      <section className="home-section" aria-labelledby="popular">
        <SectionHeading
          id="popular"
          title="Popular around you"
          href={exploreHref({ sort: "popular" })}
        />
        {!loading && popular.length === 0 ? (
          <div className="empty-state">
            <h3>Your Casablanca catalog starts here.</h3>
            <p>An administrator can add the first verified places.</p>
          </div>
        ) : (
          <div className="rail rail-popular" data-lenis-prevent-horizontal>
            {loading ? (
              <CardSkeletons count={3} />
            ) : (
              popular.map((p) => <PlaceCard key={p.id} place={p} />)
            )}
          </div>
        )}
      </section>
      {(hasOffers || free.length > 0) && (
        <section className="home-section" aria-labelledby="deals">
          <div className="mobile-only">
            <SectionHeading
              id="deals"
              title={hasOffers ? "Good deals" : "Free to enjoy"}
              href={hasOffers ? "/deals" : exploreHref({ entry: "free" })}
            />
          </div>
          <div className="deal-strip">
            <Link
              className="deal-promo"
              href={hasOffers ? "/deals" : exploreHref({ entry: "free" })}
            >
              <strong>
                {hasOffers ? "Good deals" : "Free to enjoy"}
                <br />
                in Casablanca
              </strong>
              <span>
                {hasOffers
                  ? "Discounts, special offers and exclusive benefits."
                  : "No live offers today, so here are outings with free entry."}
              </span>
              <Sparks />
              <span className="round-arrow is-dark" aria-hidden="true">
                <ArrowRight size={20} />
              </span>
            </Link>
            {hasOffers
              ? offers.map(({ deal, place }) => (
                  <DealCard key={deal.id} deal={deal} place={place} />
                ))
              : free.map((place) => <DealCard key={place.id} place={place} />)}
          </div>
        </section>
      )}
      {weekend.length > 0 && (
        <section className="home-section" aria-labelledby="weekend">
          <SectionHeading
            id="weekend"
            title="Weekend picks"
            href={exploreHref()}
          />
          <div className="rail rail-weekend" data-lenis-prevent-horizontal>
            {weekend.map((p) => (
              <PlaceCard key={p.id} place={p} heart="photo" />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
