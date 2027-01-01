"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Heart,
  House,
  Lightbulb,
  MapPin,
  Navigation,
  Phone,
  Share2,
  Smile,
  Star,
  Tag,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { scheduleText } from "@/lib/deal-schedule";
import { send } from "@/lib/api";
import { businessHref } from "@/lib/business";
import { exploreHref } from "@/lib/discovery";
import { days, entryKinds, facilities, openStatus, casablancaNow } from "@/lib/visit";
import { changedByOwner, defaultCity, type Place } from "@/lib/data";
import { useCatalog, useCatalogData } from "@/components/catalog-provider";
import { categoryStyle } from "@/components/category-icon";
import { ActivityIcon } from "@/components/activity-icon";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PlaceBooking } from "@/components/place-booking";
import { PlaceGallery } from "@/components/place-gallery";
import { PlaceContact } from "@/components/place-contact";
import { PlacePasses } from "@/components/place-passes";
import { PlaceLocation } from "@/components/place-location";
import { PlaceReviews } from "@/components/place-reviews";
import { PlaceTabs } from "@/components/place-tabs";
import { Brand } from "@/components/shell";

const audienceLabels: Record<string, { label: string; Icon: typeof Users; tone: string }> = {
  Solo: { label: "Solo", Icon: User, tone: "blue" },
  Couple: { label: "Couples", Icon: Heart, tone: "rose" },
  Friends: { label: "Friends", Icon: Users, tone: "ink" },
  Family: { label: "Families", Icon: Users, tone: "orange" },
};
const audienceText = (audience: string[]) =>
  audience.map((a) => audienceLabels[a]?.label ?? a).join(", ");
const dateText = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { timeZone: "Africa/Casablanca" });
function shiftText(place: Place, day: (typeof days)[number]) {
  const shift = place.visit?.schedule?.[day];
  if (!shift) return "Closed";
  return shift.pause
    ? `${shift.open} – ${shift.pause.start}, ${shift.pause.end} – ${shift.close}`
    : `${shift.open} – ${shift.close}`;
}
function BackBar() {
  const router = useRouter();
  return (
    <button
      className="icon-button"
      aria-label="Back"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push("/explore");
      }}
    >
      <ArrowLeft />
    </button>
  );
}
function PlaceMissing({
  loading,
  failed,
  onRetry,
}: {
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <main id="main" className="page">
      <div className="place-bar">
        <BackBar />
        <Brand />
      </div>
      {loading ? (
        <LoadingSkeleton label="Loading place" />
      ) : failed ? (
        <LoadProblem what="this place" onRetry={onRetry} />
      ) : (
        <div className="empty-state">
          <h1>Place not found</h1>
          <p>It may have been moved or unpublished.</p>
          <Link className="button button-primary" href="/explore">
            Explore places
          </Link>
        </div>
      )}
    </main>
  );
}
// The server sends the place itself. Reviews, deals and saves load in the browser.
export function PlaceView({ slug, initialPlace }: { slug: string; initialPlace?: Place }) {
  const [allActivities, setAllActivities] = useState(false);
  const {
    cities,
    demo: sampleCatalog,
    saved,
    toggleSave,
    pendingSaves,
    authLoading,
    savedLoading,
    setNotice,
  } = useCatalog();
  const {
    data: details,
    loading,
    failed,
    retry,
  } = useCatalogData(`place:${slug}`, (catalog) => catalog.place(slug));
  // Samples are not real places, and the details of the page before may still be here.
  const real = details?.place.slug === slug && !sampleCatalog;
  useEffect(() => {
    // Only a number for its business, so a failure is nobody's problem.
    if (real) void send("POST", `/places/${encodeURIComponent(slug)}/view`).catch(() => {});
  }, [real, slug]);
  const place = details?.place ?? initialPlace;
  if (!place) return <PlaceMissing loading={loading} failed={failed} onRetry={retry} />;
  // Samples replace the catalog when it is unreachable, but not a real place.
  const demo = sampleCatalog && !!details;

  const visit = place.visit ?? {};
  const reviewTotal = details?.review_count ?? 0;
  const reviewCount = `${reviewTotal} ${reviewTotal === 1 ? "review" : "reviews"}`;
  const offers = details?.deals ?? [];
  const bookable = details?.bookable ?? [];
  const passes = details?.passes ?? [];
  const photos = [...new Set([place.image || "/placeholder.svg", ...(visit.photos ?? [])])];
  const activities = place.activities
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
  const city = place.city ?? defaultCity;
  const address = place.address.trim() || [place.name, place.neighborhood].join(", ");
  const destination = encodeURIComponent(
    address.toLowerCase().includes(city.toLowerCase()) ? address : `${address}, ${city}, Morocco`,
  );
  const directions = visit.googleMapsUrl?.startsWith("https://")
    ? visit.googleMapsUrl
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
  const waze = visit.wazeUrl?.startsWith("https://")
    ? visit.wazeUrl
    : `https://www.waze.com/ul?q=${destination}&navigate=yes`;
  const website = /^https?:\/\//.test(place.website) ? place.website : "";
  const booking = visit.bookingUrl?.startsWith("https://") ? visit.bookingUrl : "";
  const callToBook = !!place.phone && !!visit.reservation && visit.reservation !== "Not needed";
  const entry = entryKinds.filter((kind) => visit.entry?.includes(kind));
  const offered = facilities.filter((facility) => visit.facilities?.includes(facility));
  const status = openStatus(visit.schedule);
  const today = casablancaNow().day;
  const franchise = visit.franchise?.trim();
  const branches = details?.branches ?? [];
  const { Icon: CategoryIcon } = categoryStyle(place.category);
  const isSaved = saved.includes(place.id);
  const saveProps = {
    onClick: () => void toggleSave(place.id),
    disabled: pendingSaves.includes(place.id) || authLoading || savedLoading,
    "aria-busy": pendingSaves.includes(place.id),
    "aria-pressed": isSaved,
  };
  const heart = <Heart size={20} fill={isSaved ? "currentColor" : "none"} />;

  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: place!.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("Link copied. Send it to whoever’s coming along.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNotice("Couldn’t share this page. Copy the address from your browser.");
    }
  }
  const mainAction = bookable.length ? (
    <a className="button button-orange" href="#book">
      <CalendarCheck size={21} aria-hidden="true" /> Book a time
    </a>
  ) : passes.length ? (
    <a className="button button-orange" href="#passes">
      <CreditCard size={21} aria-hidden="true" /> See the passes
    </a>
  ) : booking ? (
    <a className="button button-orange" href={booking} target="_blank" rel="noreferrer">
      <CalendarCheck size={21} aria-hidden="true" /> Check availability
    </a>
  ) : callToBook ? (
    <a className="button button-orange" href={`tel:${place.phone}`}>
      <Phone size={20} aria-hidden="true" /> Call to book
    </a>
  ) : null;
  return (
    <main id="main" className="page place-page">
      <div className="place-bar">
        <BackBar />
        <Brand />
        <button
          {...saveProps}
          className={isSaved ? "icon-button is-saved" : "icon-button"}
          aria-label={isSaved ? "Unsave this place" : "Save this place"}
        >
          {heart}
        </button>
        <button className="icon-button" aria-label="Share this place" onClick={() => void share()}>
          <Share2 size={20} />
        </button>
      </div>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/" aria-label="Home">
          <House size={18} />
        </Link>
        <ChevronRight size={15} aria-hidden="true" />
        <Link href="/explore">Explore</Link>
        <ChevronRight size={15} aria-hidden="true" />
        <Link href={exploreHref({ category: place.category })}>{place.category}</Link>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{place.name}</span>
      </nav>
      <div className="place-layout">
        <div className="place-lead">
          <PlaceGallery
            photos={photos}
            name={place.name}
            sample={demo}
            premium={!!details?.premium}
          />
          <div className="place-title">
            <div>
              <h1>{place.name}</h1>
              <p className="place-facts">
                {!!details?.rating && (
                  <a className="place-rating" href="#reviews">
                    <Star size={19} fill="currentColor" aria-hidden="true" />
                    <strong>{details.rating.toFixed(1)}</strong>
                    <span>({reviewCount})</span>
                  </a>
                )}
                <Link href={exploreHref({ category: place.category })}>
                  <CategoryIcon size={18} aria-hidden="true" /> {place.category}
                </Link>
              </p>
              <p className="place-facts">
                <Link
                  href={exploreHref({
                    city: cities.length > 1 ? city : "",
                    area: place.neighborhood,
                  })}
                >
                  <MapPin size={18} aria-hidden="true" /> {place.neighborhood}, {city}
                </Link>
                {status && (
                  <span className={status.open ? "open-now" : "closed-now"}>
                    <i aria-hidden="true" />
                    <strong>{status.open ? "Open now" : "Closed now"}</strong> · {status.detail}
                  </span>
                )}
              </p>
            </div>
            <div className="place-title-actions">
              <button {...saveProps} className="button button-outline">
                {heart} {isSaved ? "Saved" : "Save"}
              </button>
              <button className="button button-outline" onClick={() => void share()}>
                <Share2 size={18} aria-hidden="true" /> Share
              </button>
            </div>
          </div>
          <div className="quick-actions">
            <a href={directions} target="_blank" rel="noreferrer">
              <MapPin size={22} aria-hidden="true" /> Directions
            </a>
            {place.phone && (
              <a href={`tel:${place.phone}`}>
                <Phone size={21} aria-hidden="true" /> Call
              </a>
            )}
            {website && (
              <a href={website} target="_blank" rel="noreferrer">
                <ExternalLink size={21} aria-hidden="true" /> Website
              </a>
            )}
            <button onClick={() => void share()}>
              <Share2 size={21} aria-hidden="true" /> Share
            </button>
          </div>
          {demo && (
            <p className="demo-banner">
              Sample listing with illustrative photos and details. Confirm real venue information
              before planning a visit.
            </p>
          )}
        </div>
        <PlaceTabs
          tabs={[
            { id: "overview", label: "Overview" },
            ...(bookable.length ? [{ id: "book", label: "Book" }] : []),
            ...(passes.length ? [{ id: "passes", label: "Passes" }] : []),
            { id: "activities", label: "Activities & prices", short: "Activities" },
            { id: "info", label: "Info & hours", short: "Info" },
            { id: "getting-there", label: "How to get there", underInfo: true },
            { id: "tips", label: "Tips", underInfo: true },
            {
              id: "reviews",
              label: details ? `Reviews (${reviewTotal})` : "Reviews",
              short: "Reviews",
            },
          ]}
        />
        <div className="place-main">
          <section id="overview">
            <h2>About</h2>
            <p>{place.description || "No description yet."}</p>
            <ul className="audience">
              {place.audience.map((a) => {
                const { label, Icon, tone } = audienceLabels[a] ?? {
                  label: a,
                  Icon: Users,
                  tone: "ink",
                };
                return (
                  <li key={a} className={`tone-${tone}`}>
                    <Icon size={20} aria-hidden="true" /> {label}
                  </li>
                );
              })}
              {place.kid_friendly && (
                <li className="tone-yellow">
                  <Smile size={20} aria-hidden="true" /> Kid-friendly
                </li>
              )}
            </ul>
          </section>
          {bookable.length > 0 && <PlaceBooking place={place} offers={bookable} />}
          {passes.length > 0 && <PlacePasses place={place} plans={passes} />}
          <section id="activities">
            <div className="section-heading-row">
              <h2>
                <span className="tab-short">Activities</span>
                <span className="tab-full">Activities & prices</span>
              </h2>
              {activities.length > 3 && !allActivities && (
                <button className="see-all" onClick={() => setAllActivities(true)}>
                  See all
                </button>
              )}
            </div>
            {activities.length > 0 ? (
              <ul className={allActivities ? "activity-list" : "activity-list is-short"}>
                {activities.map((activity) => {
                  const price = visit.prices?.[activity];
                  return (
                    <li key={activity}>
                      <ActivityIcon activity={activity} category={place.category} />
                      <span>
                        <strong>{activity}</strong>
                        {price?.unit && <small>{price.unit}</small>}
                      </span>
                      {price && (
                        <b>{Number(price.from) === 0 ? "Free" : `From ${price.from} MAD`}</b>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>Activities have not been added yet.</p>
            )}
            <p className="entry-price">
              {place.price === null ? (
                "Entry price not confirmed. Check with the venue before you go."
              ) : place.price === 0 ? (
                <strong>Free entry</strong>
              ) : (
                <>
                  Prices start from <strong>{place.price} MAD</strong> per person
                </>
              )}
            </p>
          </section>
          {offered.length > 0 && (
            <section>
              <h2>Facilities</h2>
              <ul className="audience">
                {offered.map((facility) => (
                  <li key={facility} className="tone-green">
                    <Check size={18} aria-hidden="true" /> {facility}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {offers.length > 0 && (
            <section>
              <h2>Good deals here</h2>
              {offers.map((d) => (
                <article key={d.id} className="place-offer">
                  <Tag size={20} aria-hidden="true" />
                  <div>
                    <h3>{d.title}</h3>
                    {d.description && <p>{d.description}</p>}
                    {d.conditions && <p>{d.conditions}</p>}
                    <small>{scheduleText(d)}</small>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
        <aside className="place-side">
          <section className="side-card" id="info">
            <h2>
              <span className="tab-full">Quick info</span>
              <span className="tab-short">Info & hours</span>
            </h2>
            <dl className="quick-info">
              <div>
                <dt>
                  <Coins size={20} aria-hidden="true" /> Price
                </dt>
                <dd>
                  {place.price === null ? (
                    "Not confirmed"
                  ) : place.price === 0 ? (
                    <strong>Free entry</strong>
                  ) : (
                    <>
                      From <strong>{place.price} MAD</strong>
                    </>
                  )}
                </dd>
              </div>
              {entry.length > 0 && (
                <div>
                  <dt>
                    <Ticket size={20} aria-hidden="true" /> To get in
                  </dt>
                  <dd>{entry.join(", ")}</dd>
                </div>
              )}
              <div className={visit.schedule ? undefined : "is-long"}>
                <dt>
                  <Clock size={20} aria-hidden="true" /> Opening hours
                </dt>
                <dd>
                  {visit.schedule ? shiftText(place, today) : place.hours || "Not yet provided"}
                </dd>
              </div>
              {visit.schedule && (
                <details className="week-hours">
                  <summary>See all week</summary>
                  <ul>
                    {days.map((day) => (
                      <li key={day} className={day === today ? "is-today" : undefined}>
                        <span>{day}</span> {shiftText(place, day)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {visit.reservation && (
                <div>
                  <dt>
                    <CalendarCheck size={20} aria-hidden="true" /> Reservation
                  </dt>
                  <dd>{visit.reservation}</dd>
                </div>
              )}
              {place.audience.length > 0 && (
                <div>
                  <dt>
                    <Users size={20} aria-hidden="true" /> Suitable for
                  </dt>
                  <dd>{audienceText(place.audience)}</dd>
                </div>
              )}
              <div>
                <dt>
                  <Tag size={20} aria-hidden="true" /> Type
                </dt>
                <dd>
                  {place.outdoor ? "Outdoor" : "Indoor"} · {place.category}
                </dd>
              </div>
            </dl>
            {(mainAction || website || place.phone) && (
              <div className="side-actions">
                {mainAction}
                {website && (
                  <a
                    className="button button-outline"
                    href={website}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Visit website <ExternalLink size={16} aria-hidden="true" />
                  </a>
                )}
                {place.phone && (!callToBook || bookable.length + passes.length > 0) && (
                  <a className="button button-outline" href={`tel:${place.phone}`}>
                    <Phone size={16} aria-hidden="true" /> {place.phone}
                  </a>
                )}
              </div>
            )}
            <PlaceContact visit={visit} />
            <small>
              {changedByOwner(place)
                ? `Updated by the business on ${dateText(place.owner_updated_at!)}.`
                : place.verified_at
                  ? `Information reviewed ${dateText(place.verified_at)}.`
                  : "Information not yet verified."}{" "}
              Prices and hours can change. Confirm with the venue.
            </small>
            {details && !details.managed && !demo && (
              <small>
                Is this your place?{" "}
                <Link className="text-link" href={businessHref({ place: place.slug })}>
                  Manage this page
                </Link>
              </small>
            )}
          </section>
          <PlaceLocation
            place={place}
            address={address}
            destination={destination}
            directions={directions}
            waze={waze}
          />
        </aside>
        <div className="place-more">
          <section id="tips">
            <h2>Tips before you go</h2>
            <p className="tip">
              <Lightbulb size={22} aria-hidden="true" />
              <span>{place.tips || "No tips yet."}</span>
            </p>
          </section>
          {franchise && branches.length > 0 && (
            <section>
              <h2>More {franchise} branches</h2>
              <ul className="branches">
                {branches.map((p) => (
                  <li key={p.id}>
                    <Link href={`/places/${p.slug}`}>
                      <MapPin size={18} aria-hidden="true" />
                      <span>
                        <strong>{p.name}</strong>
                        {p.address || p.neighborhood}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <PlaceReviews placeId={place.id} count={reviewTotal} demo={demo} />
        </div>
      </div>
      <div className="place-cta">
        {mainAction ?? (
          <a className="button button-orange" href={directions} target="_blank" rel="noreferrer">
            <Navigation size={20} aria-hidden="true" /> Get directions
          </a>
        )}
      </div>
    </main>
  );
}
