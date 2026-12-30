import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import type { Card } from "@/lib/catalog";
import type { Deal } from "@/lib/data";
import { dealBadge, untilDate } from "@/lib/discovery";
import { PlaceImage } from "./place-card";

// Without a deal, the card presents a place with free entry instead.
export function DealCard({ place, deal }: { place: Card; deal?: Deal }) {
  return (
    <article className="deal-card">
      <div className="deal-photo">
        <PlaceImage src={place.image} sizes="(min-width: 1024px) 240px, 40vw" />
      </div>
      <div className="deal-body">
        <span className={deal ? "deal-badge" : "deal-badge is-free"}>
          {deal ? dealBadge(deal) : "Free entry"}
        </span>
        <h3>
          <Link href={`/places/${place.slug}`}>{place.name}</Link>
        </h3>
        <p>{deal ? deal.title : place.activities}</p>
        <p className="deal-meta">
          {deal ? (
            <>
              <CalendarDays size={16} aria-hidden="true" /> Until{" "}
              {untilDate(deal.expires_at)}
            </>
          ) : (
            <>
              <MapPin size={16} aria-hidden="true" /> {place.neighborhood}
            </>
          )}
        </p>
      </div>
      <span className="round-arrow" aria-hidden="true">
        <ArrowRight size={18} />
      </span>
    </article>
  );
}
