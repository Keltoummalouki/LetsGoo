"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarDays,
  CreditCard,
  IdCard,
  MapPin,
  Pencil,
  Plus,
  ScanLine,
  Store,
  Ticket,
  Undo2,
} from "lucide-react";
import { get, send } from "@/lib/api";
import {
  businessHref,
  explain,
  viewDays,
  type Business,
  type OwnRequest,
  type Profile,
} from "@/lib/business";
import { plural } from "@/lib/admin";
import { ConfirmButton, Status, useAction } from "@/components/admin/parts";
import { useCatalog } from "@/components/catalog-provider";
import { PremiumStatus } from "@/components/premium-status";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PhoneField } from "@/components/phone-field";
import { PlaceImage } from "@/components/place-card";
import { SignInLink } from "@/components/sign-in-link";
import { Button } from "@/components/ui/button";
import { Bookings } from "./bookings";
import { Offers } from "./offers";
import { Passes } from "./passes";
import { OwnPlaceForm } from "./place-form";
import { BusinessPoints } from "./points";
import { RequestPlace } from "./request-place";
import { Scan } from "./scan";
import { BusinessSteps } from "./steps";

// On phones the menu is a row that scrolls sideways. This brings the open section into it.
function reveal(link: HTMLElement | null) {
  const row = link?.parentElement;
  if (!link || !row) return;
  const [at, frame] = [link.getBoundingClientRect(), row.getBoundingClientRect()];
  row.scrollLeft += at.left - frame.left - (frame.width - at.width) / 2;
}

export function BusinessHome() {
  const { user, authLoading, accountError, retryAccount } = useCatalog();
  if (authLoading && !user)
    return (
      <main id="main" className="page">
        <LoadingSkeleton label="Loading your business" />
      </main>
    );
  if (!user && accountError)
    return (
      <main id="main" className="page empty-state">
        <h1>Your business</h1>
        <p role="alert">{accountError}</p>
        <Button onClick={() => void retryAccount()}>Try again</Button>
      </main>
    );
  if (!user) return <Welcome />;
  return <Desk key={user.id} />;
}

function Welcome() {
  return (
    <main id="main" className="page city-desk business-start">
      <h1>Run a place? Make its page yours.</h1>
      <BusinessPoints />
      <p>Create an account, complete your business profile, and we’ll confirm it.</p>
      <SignInLink className="button button-primary">Sign in to start</SignInLink>
    </main>
  );
}

const sections = [
  { key: "places", label: "My places", Icon: MapPin },
  { key: "scan", label: "Scan tickets", Icon: ScanLine },
  { key: "bookings", label: "Bookings", Icon: CalendarDays },
  { key: "offers", label: "Offers", Icon: Ticket },
  { key: "passes", label: "Passes", Icon: CreditCard },
  { key: "details", label: "Business details", Icon: IdCard },
  { key: "add", label: "Add a place", Icon: Plus },
];
function Desk() {
  const params = useSearchParams();
  const [business, setBusiness] = useState<Business | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    () =>
      get<Business>("/business").then(
        (next) => {
          setBusiness(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useEffect(() => void load(), [load]);
  if (!business)
    return failed ? (
      <main id="main" className="page empty-state">
        <h1>Your business</h1>
        <p role="alert">We couldn’t load your business. Please try again.</p>
        <Button onClick={() => void load()}>Try again</Button>
      </main>
    ) : (
      <main id="main" className="page">
        <LoadingSkeleton label="Loading your business" />
      </main>
    );
  const { owner, places, visitors, requests } = business;
  const choice = params.get("place") ?? "";
  // After a refusal they correct what they sent, instead of starting again.
  const before = requests[0]?.status === "refused" ? requests[0].proposal : null;
  const request = <RequestPlace owner={owner} choice={choice} before={before} onSent={load} />;
  const waiting = requests.some(({ status }) => status === "pending");
  if (!owner)
    return (
      <main id="main" className="page city-desk business-start">
        <h1>{waiting ? "Your profile is being checked." : "Complete your business profile."}</h1>
        <BusinessSteps current={waiting ? 2 : 1} />
        {waiting && (
          <p>
            Your business isn’t confirmed yet. We’ll email you our answer, and your page then
            appears in search.
          </p>
        )}
        <Requests requests={requests} onChange={load} />
        {(!waiting || choice) && request}
      </main>
    );
  // A link from a place page only names the place.
  const asked = params.get("section") ?? (choice ? "add" : "");
  const current = sections.find(({ key }) => key === asked) ?? sections[0];
  const editing = places.find((place) => place.id === params.get("edit"));
  return (
    <main id="main" className="page admin-page city-desk">
      <aside className="desk-rail">
        <div className="desk-brand">
          <Store size={26} aria-hidden="true" /> My business
        </div>
        <nav className="desk-nav" aria-label="Business sections">
          {sections.map(({ key, label, Icon }) => (
            <Link
              key={key}
              ref={key === current.key ? reveal : undefined}
              href={businessHref({ section: key })}
              aria-current={key === current.key ? "page" : undefined}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="desk-work">
        <h1>{current.label}</h1>
        {owner.suspended && (
          <p className="desk-alert" role="alert">
            Your business is suspended, so visitors can’t see your places and you can’t change them.
            Contact us to find out why. You can still scan tickets, and see and cancel bookings and
            passes.
          </p>
        )}
        {current.key === "scan" ? (
          <Scan key={params.get("code")} code={params.get("code") ?? ""} />
        ) : current.key === "passes" ? (
          <Passes places={places} editing={params.get("plan")} suspended={owner.suspended} />
        ) : current.key === "bookings" ? (
          <Bookings places={places} suspended={owner.suspended} />
        ) : owner.suspended ? null : current.key === "offers" ? (
          <Offers places={places} editing={params.get("offer")} />
        ) : current.key === "details" ? (
          <Details owner={owner} onSaved={load} />
        ) : current.key === "add" ? (
          <>
            <Requests requests={requests} onChange={load} />
            {request}
          </>
        ) : editing ? (
          <OwnPlaceForm key={editing.id} place={editing} onSaved={load} />
        ) : (
          <OwnPlaces places={places} visitors={visitors} />
        )}
      </div>
    </main>
  );
}

function OwnPlaces({ places, visitors }: Pick<Business, "places" | "visitors">) {
  if (!places.length)
    return (
      <section className="desk-panel">
        <p>You don’t manage a place right now.</p>
        <Link className="button button-primary" href={businessHref({ section: "add" })}>
          Add a place
        </Link>
      </section>
    );
  return (
    <section className="desk-panel">
      <div className="desk-rows">
        {places.map((place) => {
          const missing = [
            !place.image && "a photo",
            !place.description && "a description",
            !place.visit?.schedule && !place.hours && "opening hours",
            !place.phone && "a phone number",
          ].filter(Boolean);
          return (
            <article className="desk-row" key={place.id}>
              <div className="desk-thumb">
                <PlaceImage src={place.image} sizes="90px" />
              </div>
              <div className="desk-row-main">
                <h3>
                  {place.published ? (
                    <Link href={`/places/${place.slug}`}>{place.name}</Link>
                  ) : (
                    place.name
                  )}{" "}
                  <Status tone={place.published ? "on" : "warn"}>
                    {place.published ? "Online" : "Not online yet"}
                  </Status>
                </h3>
                <p>
                  {place.category} · {place.neighborhood}, {place.city}
                </p>
                {place.published && (
                  <p>
                    <strong>{plural(visitors[place.id] ?? 0, "visitor")}</strong> in the last{" "}
                    {viewDays} days
                  </p>
                )}
                {missing.length > 0 && <p>Still missing: {missing.join(", ")}.</p>}
                {!place.published && <p>Our team puts the page online once it’s complete.</p>}
              </div>
              <div className="desk-row-actions">
                <Link
                  className="button button-ghost"
                  aria-label={`Edit ${place.name}`}
                  href={businessHref({ edit: place.id })}
                >
                  <Pencil size={16} aria-hidden="true" /> Edit
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      <p className="muted">
        Each person counts once a day on each page. Your own visits don’t count.
      </p>
    </section>
  );
}

function Details({ owner, onSaved }: { owner: Profile; onSaved: () => Promise<void> }) {
  const act = useAction(explain);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: owner.name, email: owner.email, phone: owner.phone });
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <form
      className="admin-form desk-panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await act(send("PATCH", "/business", form), "Business details saved.")) await onSaved();
        setBusy(false);
      }}
    >
      <p>
        Your account: <Status tone="on">Confirmed</Status>{" "}
        <PremiumStatus until={owner.premium_until} />
      </p>
      <p className="muted">
        How our team reaches you. Visitors don’t see this: they see the contact details on each
        place.
      </p>
      <div className="form-grid">
        <label>
          Business name
          <input required maxLength={120} {...field("name")} />
        </label>
        <label>
          Contact email
          <input required type="email" maxLength={254} {...field("email")} />
        </label>
        <PhoneField
          label="Phone number"
          required
          autoComplete="tel"
          value={form.phone}
          onChange={(phone) => setForm({ ...form, phone })}
        />
      </div>
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : "Save details"}</Button>
      </div>
    </form>
  );
}

const statuses = {
  pending: { label: "Not confirmed yet", tone: "warn" },
  approved: { label: "Confirmed", tone: "on" },
  refused: { label: "Refused", tone: "off" },
} as const;
function Requests({
  requests,
  onChange,
}: {
  requests: OwnRequest[];
  onChange: () => Promise<void>;
}) {
  const act = useAction(explain);
  if (!requests.length) return null;
  return (
    <section className="desk-panel" aria-labelledby="own-requests">
      <h2 id="own-requests">Your requests</h2>
      <div className="desk-rows">
        {requests.map((request) => (
          <article className="desk-row" key={request.id}>
            <div className="desk-row-main">
              <h3>
                {request.slug ? (
                  <Link href={`/places/${request.slug}`}>{request.name}</Link>
                ) : (
                  request.name
                )}{" "}
                <Status tone={statuses[request.status].tone}>
                  {statuses[request.status].label}
                </Status>
              </h3>
              <p>
                {request.proposal ? "New place" : "Listed place"} · Sent{" "}
                {new Date(request.created_at).toLocaleDateString("en-GB")}
              </p>
              {request.answer && <p className="desk-quote">{request.answer}</p>}
            </div>
            {request.status === "pending" && (
              <div className="desk-row-actions">
                <ConfirmButton
                  icon={<Undo2 size={16} />}
                  label="Withdraw"
                  name={`the request for ${request.name}`}
                  question={`Withdraw your request for ${request.name}?`}
                  confirm="Withdraw"
                  onConfirm={async () => {
                    if (
                      await act(
                        send("DELETE", `/business/requests/${request.id}`),
                        "Request withdrawn.",
                      )
                    )
                      await onChange();
                  }}
                />
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
