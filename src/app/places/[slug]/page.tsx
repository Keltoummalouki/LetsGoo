"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock,
  Coins,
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
  Trash2,
  User,
  Users,
} from "lucide-react";
import { availableToday, scheduleText } from "@/lib/deal-schedule";
import { exploreHref } from "@/lib/discovery";
import { days, openStatus, casablancaNow } from "@/lib/visit";
import { supabase } from "@/lib/supabase";
import type { Place, Review } from "@/lib/data";
import { useCatalog } from "@/components/catalog-provider";
import { categoryStyle } from "@/components/category-icon";
import { ActivityIcon } from "@/components/activity-icon";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PlaceGallery } from "@/components/place-gallery";
import { PlaceLocation } from "@/components/place-location";
import { PlaceTabs } from "@/components/place-tabs";
import { Brand } from "@/components/shell";
import { Button } from "@/components/ui/button";

const audienceLabels: Record<string, { label: string; Icon: typeof Users; tone: string }> = {
  Solo: { label: "Solo", Icon: User, tone: "blue" },
  Couple: { label: "Couples", Icon: Heart, tone: "rose" },
  Friends: { label: "Friends", Icon: Users, tone: "ink" },
  Family: { label: "Families", Icon: Users, tone: "orange" },
};
const audienceText = (audience: string[]) =>
  audience.map((a) => audienceLabels[a]?.label ?? a).join(", ");
function shiftText(place: Place, day: (typeof days)[number]) {
  const shift = place.visit?.schedule?.[day];
  if (!shift) return "Closed";
  return shift.pause
    ? `${shift.open} – ${shift.pause.start}, ${shift.pause.end} – ${shift.close}`
    : `${shift.open} – ${shift.close}`;
}
function ReviewEditor({
  placeId,
  userId,
  existing,
}: {
  placeId: string;
  userId: string;
  existing: Review | undefined;
}) {
  const { reload, setNotice } = useCatalog();
  const [body, setBody] = useState(existing?.body ?? ""),
    [rating, setRating] = useState(String(existing?.rating ?? 5)),
    [busy, setBusy] = useState(false);

  const [name,setName] = useState(existing?.display_name ?? "");
  const [errorText,setErrorText] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    if(body.trim().length < 10) { setErrorText("Describe your visit in at least 10 characters."); return; }
    setErrorText(""); setBusy(true);
    try {
      const { error } = await supabase.from("reviews").upsert(
        {
          ...(existing ? { id: existing.id } : {}),
          place_id: placeId,
          user_id: userId,
          rating: Number(rating),
          body:body.trim(),
          ...(name.trim() || existing?.display_name ? {display_name:name.trim() || null} : {}),
        },
        { onConflict: "user_id,place_id" },
      );
      if (error) throw new Error(error.message);
      await reload();
      setNotice("Your review was published as a community report.");
    } catch (e) {
      setErrorText(
        e instanceof Error
          ? e.message
          : "Could not publish your review. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <h3>{existing ? "Update your review" : "How was your visit?"}</h3>
      <fieldset><legend>Rating</legend><div className="review-stars">{[1,2,3,4,5].map(n=><label key={n} className="star-choice"><input type="radio" name="rating" aria-label={n+" stars"} checked={Number(rating)===n} onChange={()=>setRating(String(n))}/><Star aria-hidden="true" fill={Number(rating)>=n?"currentColor":"none"}/></label>)}</div></fieldset>
      <label>Public name (optional)<input value={name} maxLength={80} onChange={e=>setName(e.target.value)} placeholder="Leave blank for an anonymous review"/></label>
      <label>
        Your experience
        <textarea
          required
          aria-describedby="review-length"
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What should the next visitor know?"
        />
      </label>
      <small id="review-length">At least 10 characters · {body.trim().length}/2000</small>
      {errorText && <p role="alert">{errorText}</p>}
      <Button disabled={busy}><Check size={16}/>
        {busy ? "Publishing…" : existing ? "Update review" : "Publish review"}
      </Button>
    </form>
  );
}
export default function PlacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const [allActivities, setAllActivities] = useState(false);
  const {
    places,
    reviews,
    deals,
    loading,
    demo,
    saved,
    toggleSave,
    pendingSaves,
    authLoading,
    savedLoading,
    user,
    reload,
    setNotice,
  } = useCatalog();
  const place = places.find((p) => p.slug === slug && p.published);
  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/explore");
  };
  if (loading || !place)
    return (
      <main id="main" className="page">
        <div className="place-bar">
          <button className="icon-button" aria-label="Back" onClick={goBack}>
            <ArrowLeft />
          </button>
          <Brand />
        </div>
        {loading ? (
          <LoadingSkeleton label="Loading place" />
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

  const visit = place.visit ?? {};
  const placeReviews = reviews.filter((r) => r.place_id === place.id);
  const average = placeReviews.length
    ? placeReviews.reduce((sum, r) => sum + r.rating, 0) / placeReviews.length
    : 0;
  const reviewCount = `${placeReviews.length} ${placeReviews.length === 1 ? "review" : "reviews"}`;
  const existing = placeReviews.find((r) => r.user_id === user?.id);
  const offers = deals.filter(
    (d) => d.place_id === place.id && availableToday(d),
  );
  const photos = [
    ...new Set([place.image || "/placeholder.svg", ...(visit.photos ?? [])]),
  ];
  const activities = place.activities
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
  const city = place.city ?? "Casablanca";
  const address =
    place.address.trim() || [place.name, place.neighborhood].join(", ");
  const destination = encodeURIComponent(
    address.toLowerCase().includes(city.toLowerCase())
      ? address
      : `${address}, ${city}, Morocco`,
  );
  const directions = visit.googleMapsUrl?.startsWith("https://")
    ? visit.googleMapsUrl
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
  const waze = visit.wazeUrl?.startsWith("https://")
    ? visit.wazeUrl
    : `https://www.waze.com/ul?q=${destination}&navigate=yes`;
  const website = /^https?:\/\//.test(place.website) ? place.website : "";
  const booking = visit.bookingUrl?.startsWith("https://")
    ? visit.bookingUrl
    : "";
  const callToBook =
    !!place.phone &&
    !!visit.reservation &&
    visit.reservation !== "Not needed";
  const status = openStatus(visit.schedule);
  const today = casablancaNow().day;
  const franchise = visit.franchise?.trim();
  const branches = franchise
    ? places.filter(
        (p) =>
          p.id !== place.id &&
          p.published &&
          p.visit?.franchise?.trim().toLowerCase() === franchise.toLowerCase(),
      )
    : [];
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
  async function removeReview(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) setNotice(error.message);
    else await reload();
  }
  const mainAction = booking ? (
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
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <ArrowLeft />
        </button>
        <Brand />
        <button
          {...saveProps}
          className={isSaved ? "icon-button is-saved" : "icon-button"}
          aria-label={isSaved ? "Unsave this place" : "Save this place"}
        >
          {heart}
        </button>
        <button
          className="icon-button"
          aria-label="Share this place"
          onClick={() => void share()}
        >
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
        <Link href={exploreHref({ category: place.category })}>
          {place.category}
        </Link>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{place.name}</span>
      </nav>
      <div className="place-layout">
        <div className="place-lead">
          <PlaceGallery photos={photos} name={place.name} sample={demo} />
          <div className="place-title">
            <div>
              <h1>{place.name}</h1>
              <p className="place-facts">
                {placeReviews.length > 0 && (
                  <a className="place-rating" href="#reviews">
                    <Star size={19} fill="currentColor" aria-hidden="true" />
                    <strong>{average.toFixed(1)}</strong>
                    <span>({reviewCount})</span>
                  </a>
                )}
                <Link href={exploreHref({ category: place.category })}>
                  <CategoryIcon size={18} aria-hidden="true" /> {place.category}
                </Link>
              </p>
              <p className="place-facts">
                <Link href={exploreHref({ area: place.neighborhood })}>
                  <MapPin size={18} aria-hidden="true" /> {place.neighborhood}, {city}
                </Link>
                {status && (
                  <span className={status.open ? "open-now" : "closed-now"}>
                    <i aria-hidden="true" />
                    <strong>{status.open ? "Open now" : "Closed now"}</strong> ·{" "}
                    {status.detail}
                  </span>
                )}
              </p>
            </div>
            <div className="place-title-actions">
              <button {...saveProps} className="button button-outline">
                {heart} {isSaved ? "Saved" : "Save"}
              </button>
              <button
                className="button button-outline"
                onClick={() => void share()}
              >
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
              Sample listing with illustrative photos and details. Confirm real
              venue information before planning a visit.
            </p>
          )}
        </div>
        <PlaceTabs
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "activities", label: "Activities & prices", short: "Activities" },
            { id: "info", label: "Info & hours", short: "Info" },
            { id: "getting-there", label: "How to get there", underInfo: true },
            { id: "tips", label: "Tips", underInfo: true },
            {
              id: "reviews",
              label: `Reviews (${placeReviews.length})`,
              short: "Reviews",
            },
          ]}
        />
        <div className="place-main">
          <section id="overview">
            <h2>About</h2>
            <p>{place.description}</p>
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
          <section id="activities">
            <div className="section-heading-row">
              <h2>
                <span className="tab-short">Activities</span>
                <span className="tab-full">Activities & prices</span>
              </h2>
              {activities.length > 3 && !allActivities && (
                <button
                  className="see-all"
                  onClick={() => setAllActivities(true)}
                >
                  See all
                </button>
              )}
            </div>
            {activities.length > 0 ? (
              <ul
                className={
                  allActivities ? "activity-list" : "activity-list is-short"
                }
              >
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
                        <b>
                          {Number(price.from) === 0
                            ? "Free"
                            : `From ${price.from} MAD`}
                        </b>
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
                  Prices start from <strong>{place.price} MAD</strong> per
                  person
                </>
              )}
            </p>
          </section>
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
              <div className={visit.schedule ? undefined : "is-long"}>
                <dt>
                  <Clock size={20} aria-hidden="true" /> Opening hours
                </dt>
                <dd>
                  {visit.schedule
                    ? shiftText(place, today)
                    : place.hours || "Not yet provided"}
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
                  <a className="button button-outline" href={website} target="_blank" rel="noreferrer">
                    Visit website <ExternalLink size={16} aria-hidden="true" />
                  </a>
                )}
                {place.phone && !callToBook && (
                  <a className="button button-outline" href={`tel:${place.phone}`}>
                    <Phone size={16} aria-hidden="true" /> {place.phone}
                  </a>
                )}
              </div>
            )}
            <small>
              {place.verified_at
                ? `Information reviewed ${new Date(place.verified_at).toLocaleDateString("en-GB")}.`
                : "Information not yet verified."}{" "}
              Prices and hours can change. Confirm with the venue.
            </small>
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
          <section id="reviews">
            <h2>
              Reviews <span className="count">{placeReviews.length}</span>
            </h2>
            <p className="muted">
              Visitor reports are personal experiences and have not been
              verified by LetsGoo.
            </p>
            {placeReviews.map((r) => (
              <article className="review" key={r.id}>
                <div>
                  <strong>
                    <span className="review-stars" aria-label={r.rating+" out of 5 stars"}>{[1,2,3,4,5].map(n=><Star key={n} size={16} fill={n<=r.rating?"currentColor":"none"}/>)}</span> {r.display_name || "Anonymous visitor"}
                  </strong>
                  <span>
                    {new Date(r.created_at).toLocaleDateString("en-GB")}
                  </span>
                </div>
                <p>{r.body}</p>
                {r.user_id === user?.id && (
                  <Button
                    variant="ghost"
                    onClick={() => void removeReview(r.id)}
                  >
                    <Trash2 size={16}/> Delete my review
                  </Button>
                )}
              </article>
            ))}
            {!placeReviews.length && (
              <p>No reviews yet. Be the first to share something useful.</p>
            )}
            {!demo && user ? (
              <ReviewEditor
                key={`${place.id}:${user.id}:${existing?.id ?? "new"}`}
                placeId={place.id}
                userId={user.id}
                existing={existing}
              />
            ) : (
              <p className="muted">
                {demo ? (
                  "Reviews are available on real listings."
                ) : (
                  <Link href="/account">
                    Sign in to share your experience →
                  </Link>
                )}
              </p>
            )}
          </section>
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
