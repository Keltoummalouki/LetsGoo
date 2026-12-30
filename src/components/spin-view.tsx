"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { useCatalog, useCatalogData } from "./catalog-provider";
import { categoriesIn, categoryStyle } from "./category-icon";
import { CityField, useStartCity } from "./city-field";
import { LoadProblem } from "./loading-skeleton";
import { jumpTo } from "./motion-provider";
import { PlaceCard } from "./place-card";
import type { Candidate } from "@/lib/catalog";
import { pickRandom, spinTo, wheelSlices } from "@/lib/spin";

// Matches the .wheel-disc transition in choose.css.
const spinTime = 3600;

// A point on the wheel, clockwise from the top. Rounded, so the server and the
// browser write the same numbers.
function point(angle: number, radius: number) {
  const turn = (angle * Math.PI) / 180;
  return [radius * Math.sin(turn), -radius * Math.cos(turn)].map((n) => n.toFixed(2));
}
function Wheel({ slices, angle }: { slices: string[]; angle: number }) {
  const width = 360 / slices.length;
  return (
    <svg
      className="wheel-disc"
      viewBox="-100 -100 200 200"
      style={{ transform: `rotate(${angle}deg)` }}
      aria-hidden="true"
    >
      {slices.map((category, i) => {
        const { Icon, tone } = categoryStyle(category);
        const middle = i * width;
        const from = point(middle - width / 2, 98);
        const to = point(middle + width / 2, 98);
        return (
          <g key={i} className={`tone-${tone}`}>
            <path d={`M0 0L${from}A98 98 0 0 1 ${to}Z`} />
            <g transform={`rotate(${middle}) translate(-11 -79)`}>
              <Icon size={22} />
            </g>
          </g>
        );
      })}
    </svg>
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
  // The wheel shows kinds of place. Each place keeps an equal chance, because
  // the place is drawn first and the wheel then stops on its kind.
  const slices = wheelSlices(categoriesIn(data ? places : here(facets ?? [])));

  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<Candidate | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const landing = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  // On phones the place appears under the wheel, partly off screen.
  useEffect(() => {
    if (result && landing.current) jumpTo(landing.current, "nearest");
  }, [result]);

  const spin = () => {
    const place = pickRandom(places, result?.id);
    if (!place || spinning) return;
    const matching = slices.flatMap((category, i) => (category === place.category ? [i] : []));
    const slice = matching[Math.floor(Math.random() * matching.length)];
    setAngle(spinTo(angle, slice, slices.length));
    setSpinning(true);
    setResult(null);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(
      () => {
        setSpinning(false);
        setResult(place);
      },
      still ? 0 : spinTime,
    );
  };
  const empty = !!data && !places.length;
  return (
    <>
      <h1>Let luck decide.</h1>
      <p className="page-intro">
        Spin the wheel and we’ll send you somewhere at random.
      </p>
      <CityField
        value={city}
        disabled={spinning}
        onChange={(next) => {
          setCity(next);
          setResult(null);
        }}
      />
      {demo && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      {failed ? (
        <LoadProblem what="the places" onRetry={retry} />
      ) : empty ? (
        <div className="empty-state">
          <h2>There’s nothing to spin yet.</h2>
          <p>An administrator can add the first verified places.</p>
        </div>
      ) : (
        <div className="spin-stage">
          <div className="wheel">
            <Wheel slices={slices} angle={angle} />
            <span className="wheel-pointer" aria-hidden="true" />
            {/* Not disabled while it turns, which would drop the keyboard focus. */}
            <button
              className="wheel-button"
              onClick={spin}
              disabled={loading && !data}
              aria-disabled={spinning}
              aria-label={spinning ? "Spinning" : result ? "Spin again" : "Spin the wheel"}
            >
              {result ? "Again" : "Spin"}
            </button>
          </div>
          <div className="landing" ref={landing}>
            <p className="landing-title" role="status">
              {spinning
                ? "Round and round it goes…"
                : result
                  ? `You’re going to ${result.name}!`
                  : ""}
            </p>
            {result ? (
              <div className="place-grid landing-card">
                <PlaceCard key={result.id} place={result} eager />
              </div>
            ) : (
              <div className="landing-empty">
                <MapPin size={30} aria-hidden="true" />
                <p>Your place will show up here.</p>
              </div>
            )}
          </div>
        </div>
      )}
      <p className="plan-other">
        Want something that suits your group?{" "}
        <Link className="text-link" href="/plan">
          Answer a few questions
        </Link>
      </p>
    </>
  );
}
