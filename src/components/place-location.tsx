import {
  BusFront,
  CarTaxiFront,
  CircleParking,
  MapPin,
  Navigation,
  Route,
  TramFront,
} from "lucide-react";
import type { Place } from "@/lib/data";
import { routes, type Mode } from "@/lib/visit";

const modeIcons: Record<Mode, typeof BusFront> = {
  Tramway: TramFront,
  Bus: BusFront,
  Busway: BusFront,
  "Grand taxi": CarTaxiFront,
};
function routeText(mode: Mode, [from, to]: [string, string]) {
  return mode === "Grand taxi" ? `${from} to ${to}` : `Line ${from} · ${to}`;
}
export function PlaceLocation({
  place,
  address,
  destination,
  directions,
  waze,
}: {
  place: Place;
  address: string;
  destination: string;
  directions: string;
  waze: string;
}) {
  const known = (Object.keys(routes) as Mode[]).flatMap((mode) => {
    const pair = place.visit?.routes?.[mode];
    return pair ? [{ mode, text: routeText(mode, pair) }] : [];
  });
  return (
    <section className="side-card" id="getting-there">
      <h2>Location & directions</h2>
      <iframe
        className="place-map"
        title={`Map showing ${place.name}`}
        src={`https://www.google.com/maps?q=${destination}&z=15&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <p className="place-address">
        <MapPin size={19} aria-hidden="true" /> {address}
      </p>
      <a className="button button-tint" href={directions} target="_blank" rel="noreferrer">
        <Navigation size={18} aria-hidden="true" /> Get directions
      </a>
      <a className="waze-link" href={waze} target="_blank" rel="noreferrer">
        Open in Waze
      </a>
      <ul className="transport">
        {known.map(({ mode, text }) => {
          const Icon = modeIcons[mode];
          return (
            <li key={mode}>
              <Icon size={21} aria-hidden="true" />
              <span>
                <strong>{mode}</strong>
                {text}
              </span>
            </li>
          );
        })}
        {known.length === 0 && place.transport && (
          <li>
            <Route size={21} aria-hidden="true" />
            <span>
              <strong>Getting there</strong>
              {place.transport}
            </span>
          </li>
        )}
        <li>
          <CircleParking size={21} aria-hidden="true" />
          <span>
            <strong>Parking</strong>
            {place.parking || "Not yet provided."}
          </span>
        </li>
      </ul>
    </section>
  );
}
