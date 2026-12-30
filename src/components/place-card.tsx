"use client";
import Link from "next/link";
import { Heart, MapPin, Star } from "lucide-react";
import type { Place } from "@/lib/data";
import { useCatalog } from "./catalog-provider";
import { Photo } from "./photo";

// Cards sit three across from 640px, and about two across on phones.
const cardSizes = "(min-width: 1344px) 430px, (min-width: 640px) 31vw, 50vw";
// Weekend picks sit four across, and never get narrower than 200px.
const weekendSizes =
  "(min-width: 1344px) 320px, (min-width: 800px) 25vw, (min-width: 640px) 200px, 50vw";

export function PlaceImage({
  src,
  sizes = cardSizes,
}: {
  src: string;
  sizes?: string;
}) {
  return <Photo src={src || "/placeholder.svg"} alt="" sizes={sizes} />;
}
export function PriceTag({ price }: { price: number | null }) {
  if (price === null)
    return <span className="price-tag is-unknown">Price not confirmed</span>;
  return price === 0 ? (
    <span className="price-tag is-free">Free</span>
  ) : (
    <span className="price-tag">From {price} MAD</span>
  );
}
export function PlaceCard({
  place,
  heart = "body",
}: {
  place: Place;
  heart?: "body" | "photo";
}) {
  const {
    saved,
    toggleSave,
    reviews,
    demo,
    pendingSaves,
    authLoading,
    savedLoading,
  } = useCatalog();
  const ratings = reviews.filter((r) => r.place_id === place.id);
  const isSaved = saved.includes(place.id);
  const pending = pendingSaves.includes(place.id);
  const average = ratings.length
    ? (ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length).toFixed(1)
    : null;
  return (
    <article className={`place-card heart-${heart}`}>
      <div className="card-photo">
        <PlaceImage
          src={place.image}
          sizes={heart === "photo" ? weekendSizes : cardSizes}
        />
        {average && (
          <span
            className="rating-badge"
            aria-label={`Rated ${average} out of 5 from ${ratings.length} ${ratings.length === 1 ? "review" : "reviews"}`}
            role="img"
          >
            <Star size={14} fill="currentColor" /> {average}
          </span>
        )}
        {demo && <span className="sample-tag">Sample</span>}
      </div>
      <div className="card-body">
        <h3>
          <Link href={`/places/${place.slug}`}>{place.name}</Link>
        </h3>
        <p className="card-area">
          <MapPin size={15} aria-hidden="true" /> {place.neighborhood}
        </p>
        <PriceTag price={place.price} />
      </div>
      <button
        className={`save-button ${isSaved ? "is-saved" : ""}`}
        aria-label={`${isSaved ? "Unsave" : "Save"} ${place.name}`}
        aria-pressed={isSaved}
        disabled={pending || authLoading || savedLoading}
        aria-busy={pending}
        onClick={() => void toggleSave(place.id)}
      >
        <Heart size={21} fill={isSaved ? "currentColor" : "none"} />
      </button>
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
