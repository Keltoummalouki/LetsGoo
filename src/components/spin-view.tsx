"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, MapPin, Star } from "lucide-react";
import { useCatalog, useCatalogData } from "./catalog-provider";
import { categoriesIn, categoryStyle } from "./category-icon";
import { CityField, useStartCity } from "./city-field";
import { LoadProblem } from "./loading-skeleton";
import { glideTo } from "./motion-provider";
import { PlaceImage, PriceTag, SaveButton } from "./place-card";
import { Sparks } from "./sparks";
import { Wheel } from "./wheel";
import type { Candidate } from "@/lib/catalog";
import { pickRandom, wheelSlices } from "@/lib/spin";

// The photo fills a circle by its height, so it is half as wide again.
const photoSizes = "(min-width: 1024px) 700px, (min-width: 768px) 560px, 400px";
const earlierShown = 4;
// Letters that fit on one line of a phone at full size.
const longName = 19;
// Every place drawn during this visit, the latest last. Kept outside the page, so
// they are still here after a look at one of them.
let drawnBefore: Candidate[] = [];

function Landing({ place }: { place: Candidate }) {
  const { cities } = useCatalog();
  const { Icon, tone } = categoryStyle(place.category);
  const actions = useRef<HTMLDivElement>(null);
  // The page made room when the spin started. It moves again only if that was too
  // little, on a phone held sideways for example.
  useEffect(() => glideTo(actions.current!), []);
  return (
    <div className="landing-card">
      <p className="landing-facts">
        <span className={`landing-kind tone-${tone}`}>
          <Icon size={17} aria-hidden="true" /> {place.category}
        </span>
        <span>
          <MapPin size={17} aria-hidden="true" /> {place.neighborhood}
          {cities.length > 1 && `, ${place.city}`}
        </span>
        <PriceTag price={place.price} />
        {place.rating !== null && (
          <span>
            <Star size={17} fill="currentColor" aria-hidden="true" />{" "}
            {place.rating.toFixed(1)}
          </span>
        )}
      </p>
      {place.activities && <p className="landing-activities">{place.activities}</p>}
      <div className="landing-actions" ref={actions}>
        <Link
          className="button button-primary"
          href={`/places/${place.slug}`}
          aria-label={`See the place: ${place.name}`}
        >
          See the place <ArrowRight size={19} aria-hidden="true" />
        </Link>
        <SaveButton place={place} className="button button-outline landing-save" />
      </div>
    </div>
  );
}

export function SpinView() {
  const { facets, demo } = useCatalog();
  const { data, loading, failed, retry } = useCatalogData("candidates", (catalog) =>
    catalog.candidates(),
  );
  const start = useStartCity();
  const [chosenCity, setCity] = useState("");
  const city = chosenCity || start;
  const here = <T extends { city: string }>(list: T[]) =>
    city ? list.filter((item) => item.city === city) : list;
  const places = here(data ?? []);
  const known = here(facets ?? []);
  // The wheel shows kinds of place. Each place keeps an equal chance, because
  // the place is drawn first and the wheel then stops on its kind.
  const slices = wheelSlices(categoriesIn(data ? places : known));
  const total = data ? places.length : known.reduce((sum, facet) => sum + facet.places, 0);

  const [phase, setPhase] = useState<"ready" | "turning" | "landed">("ready");
  const [drawn, setDrawn] = useState(drawnBefore);
  useEffect(() => {
    drawnBefore = drawn;
  }, [drawn]);
  const place = phase === "ready" ? undefined : drawn.at(-1);
  // The one being drawn stays a secret until the wheel stops.
  const earlier = (place ? drawn.slice(0, -1) : drawn).slice(-earlierShown).reverse();

  const draw = () => {
    const next = pickRandom(places, drawn.at(-1)?.id);
    if (!next) return;
    setDrawn([...drawn.filter(({ id }) => id !== next.id), next]);
    setPhase("turning");
    const matching = slices.flatMap((kind, i) => (kind === next.category ? [i] : []));
    return matching[Math.floor(Math.random() * matching.length)];
  };
  const empty = !!data && !places.length;
  return (
    <div className="spin-stage">
      <div className="spin-head">
        <div role="status">
          {phase === "landed" && place ? (
            <h1
              key="landed"
              className={`is-news ${place.name.length > longName ? "is-long" : ""}`}
            >
              You’re going to{" "}
              <span className="landing-name">
                <span>{place.name}!</span>
              </span>
            </h1>
          ) : phase === "turning" ? (
            <h1 key="turning" className="is-news">
              Round and round it goes…
            </h1>
          ) : (
            <>
              <h1>
                Let luck decide.
                <Sparks />
              </h1>
              <p className="page-intro">
                Spin the wheel and we’ll send you somewhere at random.
              </p>
            </>
          )}
        </div>
        <CityField
          value={city}
          disabled={phase === "turning"}
          onChange={(next) => {
            setCity(next);
            setPhase("ready");
          }}
        />
        {demo && (
          <p className="demo-banner">
            You’re exploring the sample catalog. Places, prices, and photos are
            illustrative, not verified venue information.
          </p>
        )}
      </div>
      {failed ? (
        <LoadProblem what="the places" onRetry={retry} />
      ) : empty ? (
        <div className="empty-state">
          <h2>There’s nothing to spin yet.</h2>
          <p>An administrator can add the first verified places.</p>
        </div>
      ) : (
        <Wheel
          key={city}
          slices={slices}
          open={phase === "landed"}
          disabled={loading && !data}
          onDraw={draw}
          onLand={() => setPhase("landed")}
        >
          {/* The next photo loads while the wheel turns, and the last one closes. */}
          {place &&
            drawn.slice(-2).map((shown) => (
              <Link
                key={shown.id}
                className={`wheel-photo ${phase === "landed" && shown === place ? "is-open" : ""}`}
                href={`/places/${shown.slug}`}
                // The button under the wheel leads to the same page.
                tabIndex={-1}
                aria-hidden="true"
              >
                <PlaceImage src={shown.image} sizes={photoSizes} eager />
              </Link>
            ))}
        </Wheel>
      )}
      <div className="landing">
        {!failed && !empty && (
          <div className="landing-main">
            {phase === "landed" && place ? (
              <Landing key={place.id} place={place} />
            ) : (
              <p className="spin-odds">
                {total > 1 && (
                  <strong>{total} places. Same chance for each.</strong>
                )}
                <span>Press Spin, or give the wheel a flick.</span>
              </p>
            )}
          </div>
        )}
        {earlier.length > 0 && (
          <section className="earlier" aria-labelledby="earlier">
            <h2 id="earlier">Earlier spins</h2>
            <ul>
              {earlier.map(({ id, slug, name, image, category }) => (
                <li key={id}>
                  <Link className={`tone-${categoryStyle(category).tone}`} href={`/places/${slug}`}>
                    <PlaceImage src={image} sizes="96px" />
                    <span>{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="plan-other">
          Want something that suits your group?{" "}
          <Link className="text-link" href="/plan">
            Answer a few questions
          </Link>
        </p>
      </div>
    </div>
  );
}
