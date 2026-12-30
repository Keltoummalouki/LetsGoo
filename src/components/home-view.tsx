"use client";
import Link from "next/link";
import { ArrowRight, Compass, Dices, Tag } from "lucide-react";
import { useCatalog, useCatalogData } from "@/components/catalog-provider";
import { LoadProblem } from "@/components/loading-skeleton";
import { HomeHero } from "@/components/home-hero";
import { CardSkeletons, PlaceCard } from "@/components/place-card";
import { DealCard } from "@/components/deal-card";
import { Sparks } from "@/components/sparks";
import { categoriesIn, categoryStyle } from "@/components/category-icon";
import { homePicks } from "@/lib/catalog";
import { defaultCity } from "@/lib/data";
import { exploreHref } from "@/lib/discovery";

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
type Picks = Awaited<ReturnType<typeof homePicks>>;
export function HomeView({ first }: { first?: Picks }) {
  const { facets, cities, demo } = useCatalog();
  const { data, loading, failed, retry } = useCatalogData(
    "home",
    homePicks,
    first && { key: "home", data: first },
  );
  const { popular, weekend, offers, free } = data ?? {
    popular: [],
    weekend: [],
    offers: [],
    free: [],
  };
  const waiting = loading && !data;
  const where = cities.length > 1 ? "Morocco" : (cities[0] ?? defaultCity);
  const hasOffers = offers.length > 0;
  return (
    <main id="main" className="home">
      <HomeHero />
      <nav className="tiles" aria-label="Browse by category">
        {!facets &&
          Array.from({ length: 6 }, (_, i) => (
            <span className="tile tile-loading" key={i} aria-hidden="true">
              <span className="tile-icon" />
            </span>
          ))}
        {categoriesIn(facets ?? []).map((name) => {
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
      {demo && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      <section className="home-section" aria-labelledby="undecided">
        <h2 id="undecided">Can’t decide?</h2>
        <div className="helpers">
          <Link className="helper tone-violet" href="/plan">
            <Compass size={26} aria-hidden="true" />
            <strong>Get 3 ideas</strong>
            <span>Answer a few quick questions.</span>
          </Link>
          <Link className="helper tone-orange" href="/spin">
            <Dices size={26} aria-hidden="true" />
            <strong>Spin the wheel</strong>
            <span>Let luck choose the place.</span>
          </Link>
        </div>
      </section>
      <section className="home-section" aria-labelledby="popular">
        <SectionHeading
          id="popular"
          title="Popular around you"
          href={exploreHref({ sort: "popular" })}
        />
        {failed ? (
          <LoadProblem what="these places" onRetry={retry} />
        ) : !waiting && popular.length === 0 ? (
          <div className="empty-state">
            <h3>Your {where} catalog starts here.</h3>
            <p>An administrator can add the first verified places.</p>
          </div>
        ) : (
          <div className="rail rail-popular" data-lenis-prevent-horizontal>
            {waiting ? (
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
                in {where}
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
