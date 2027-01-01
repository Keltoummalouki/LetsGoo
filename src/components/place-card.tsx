"use client";
import Link from "next/link";
import { Heart, MapPin, Star } from "lucide-react";
import type { Card } from "@/lib/catalog";
import { useCatalog } from "./catalog-provider";
import { Photo } from "./photo";
import { PremiumTag } from "./premium-tag";

// Cards sit three across from 640px, and about two across on phones.
const cardSizes = "(min-width: 1344px) 430px, (min-width: 640px) 31vw, 50vw";
// Weekend picks sit four across, and never get narrower than 200px.
const weekendSizes =
  "(min-width: 1344px) 320px, (min-width: 800px) 25vw, (min-width: 640px) 200px, 50vw";

export function PlaceImage({
  src,
  sizes = cardSizes,
  eager,
}: {
  src: string;
  sizes?: string;
  eager?: boolean;
}) {
  return <Photo src={src || "/placeholder.svg"} alt="" sizes={sizes} eager={eager} />;
}
export function PriceTag({ price }: { price: number | null }) {
  if (price === null) return <span className="price-tag is-unknown">Price not confirmed</span>;
  return price === 0 ? (
    <span className="price-tag is-free">Free</span>
  ) : (
    <span className="price-tag">From {price} MAD</span>
  );
}
export function SaveButton({
  place,
  className = "save-button",
}: {
  place: Pick<Card, "id" | "name">;
  className?: string;
}) {
  const { saved, toggleSave, pendingSaves, authLoading, savedLoading } = useCatalog();
  const isSaved = saved.includes(place.id);
  const pending = pendingSaves.includes(place.id);
  return (
    <button
      className={`${className} ${isSaved ? "is-saved" : ""}`}
      aria-label={`${isSaved ? "Unsave" : "Save"} ${place.name}`}
      aria-pressed={isSaved}
      disabled={pending || authLoading || savedLoading}
      aria-busy={pending}
      onClick={() => void toggleSave(place.id)}
    >
      <Heart size={21} fill={isSaved ? "currentColor" : "none"} />
    </button>
  );
}
export function PlaceCard({
  place,
  heart = "body",
  eager,
}: {
  place: Card;
  heart?: "body" | "photo";
  // For cards on screen from the start, so their photos do not wait.
  eager?: boolean;
}) {
  const { cities, demo } = useCatalog();
  const average = place.rating?.toFixed(1);
  return (
    <article className={`place-card heart-${heart}`}>
      <div className="card-photo">
        <PlaceImage
          src={place.image}
          sizes={heart === "photo" ? weekendSizes : cardSizes}
          eager={eager}
        />
        {average && (
          <span
            className="rating-badge"
            aria-label={`Rated ${average} out of 5 from ${place.review_count} ${place.review_count === 1 ? "review" : "reviews"}`}
            role="img"
          >
            <Star size={14} fill="currentColor" /> {average}
          </span>
        )}
        {demo && <span className="sample-tag">Sample</span>}
        {place.premium && <PremiumTag />}
      </div>
      <div className="card-body">
        <h3>
          <Link href={`/places/${place.slug}`}>{place.name}</Link>
        </h3>
        <p className="card-area">
          <MapPin size={15} aria-hidden="true" /> {place.neighborhood}
          {cities.length > 1 && `, ${place.city}`}
        </p>
        <PriceTag price={place.price} />
      </div>
      <SaveButton place={place} />
    </article>
  );
}
export function CardSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div className="place-card card-skeleton" key={i} aria-hidden="true">
      <div className="card-photo" />
      <div className="card-body">
        <i />
        <i />
      </div>
    </div>
  ));
}
