"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { get, send } from "@/lib/api";
import { businessHref, explain, type Choices, type Profile, type Proposal } from "@/lib/business";
import { emptyFilters } from "@/lib/discovery";
import { useCatalog, useCatalogData } from "@/components/catalog-provider";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PhoneField } from "@/components/phone-field";
import { PlaceImage } from "@/components/place-card";
import { SearchBox, useAction } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";
import { ProfileForm } from "./profile-form";

type Props = {
  // The owner so far, if they already manage a place.
  owner: Profile | null;
  onSent: () => Promise<void>;
};
const start = { section: "add" };
const search = { ...start, place: "find" };

// A new business completes its profile. One that we already list finds its page instead.
export function RequestPlace({
  choice,
  before,
  ...props
}: Props & { choice: string; before: Proposal | null }) {
  if (choice === "new" || (!choice && !props.owner)) return <NewPlace before={before} {...props} />;
  if (choice && choice !== "find") return <ListedPlace key={choice} slug={choice} {...props} />;
  return <FindPlace />;
}

function FindPlace() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Wait for a pause in typing before asking.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, loading, failed, retry } = useCatalogData(`find-place:${query}`, async (catalog) =>
    query ? (await catalog.search({ ...emptyFilters, q: query }, 1, { size: 8 })).items : [],
  );
  return (
    <section className="desk-panel">
      <h2>Find your place</h2>
      <p className="muted">It may already be on LetsGoo.</p>
      <div className="desk-tools find-place">
        <SearchBox label="Search by name" value={text} onChange={setText} />
      </div>
      {failed && <LoadProblem what="places" onRetry={retry} />}
      {!!query && (
        <div className="desk-rows">
          {data?.map((place) => (
            <article className="desk-row" key={place.id}>
              <div className="desk-thumb">
                <PlaceImage src={place.image} sizes="90px" />
              </div>
              <div className="desk-row-main">
                <h3>{place.name}</h3>
                <p>
                  {place.category} · {place.neighborhood}, {place.city}
                </p>
              </div>
              <Link
                className="button button-outline"
                aria-label={`${place.name} is my place`}
                href={businessHref({ ...start, place: place.slug })}
              >
                This is my place
              </Link>
            </article>
          ))}
        </div>
      )}
      {!!query && !loading && !failed && !data?.length && (
        <p className="desk-empty" role="status">
          We don’t list “{query}” yet. Add it below.
        </p>
      )}
      <Link className="button button-ghost" href={businessHref({ ...start, place: "new" })}>
        <Plus size={17} aria-hidden="true" /> My place isn’t listed
      </Link>
    </section>
  );
}

function BackToSearch() {
  return (
    <Link className="button button-ghost back-to-search" href={businessHref(search)}>
      <ArrowLeft size={17} aria-hidden="true" /> Search again
    </Link>
  );
}

function ListedPlace({ slug, ...props }: Props & { slug: string }) {
  const { data, loading, failed, retry } = useCatalogData(`place:${slug}`, (catalog) =>
    catalog.place(slug),
  );
  const found = data?.place.slug === slug ? data : null;
  return (
    <section className="desk-panel">
      <BackToSearch />
      {failed ? (
        <LoadProblem what="this place" onRetry={retry} />
      ) : loading ? (
        <LoadingSkeleton label="Loading this place" />
      ) : !found ? (
        <p className="desk-empty">We couldn’t find that place.</p>
      ) : found.managed ? (
        <>
          <h2>{found.place.name}</h2>
          <p className="desk-empty">
            Someone already manages this place. If that’s wrong, contact us.
          </p>
        </>
      ) : (
        <>
          <h2>Manage {found.place.name}</h2>
          <RequestForm place_id={found.place.id} {...props} />
        </>
      )}
    </section>
  );
}

function NewPlace({ before, ...props }: Props & { before: Proposal | null }) {
  const { data, failed, retry } = useCatalogData("choices", () =>
    get<Choices>("/business/choices"),
  );
  const router = useRouter();
  return (
    <section className="desk-panel">
      <h2>{props.owner ? "Add your place" : "Your business"}</h2>
      <p className="muted">
        Already on LetsGoo?{" "}
        <Link className="text-link" href={businessHref(search)}>
          Find your place
        </Link>
      </p>
      {failed ? (
        <LoadProblem what="the form" onRetry={retry} />
      ) : data ? (
        <ProfileForm
          choices={data}
          {...props}
          before={before}
          onSent={async () => {
            await props.onSent();
            router.push(businessHref(props.owner ? start : {}));
          }}
        />
      ) : (
        <LoadingSkeleton label="Loading the form" />
      )}
    </section>
  );
}

function RequestForm({ owner, onSent, place_id }: Props & { place_id: string }) {
  const router = useRouter();
  const act = useAction(explain);
  const { user } = useCatalog();
  const [busy, setBusy] = useState(false);
  // The first time, start from what they told us when they signed up.
  const [form, setForm] = useState({
    business_name: owner?.name ?? user?.business_name ?? "",
    phone: owner?.phone ?? user?.phone ?? "",
    proof: "",
  });
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <form
      className="admin-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const sent = await act(
          send("POST", "/business/requests", { place_id, ...form }),
          "Request sent. We’ll email you our answer.",
        );
        if (sent) {
          await onSent();
          router.push(businessHref(owner ? start : {}));
        } else setBusy(false);
      }}
    >
      <div className="form-grid">
        <label>
          Business name
          <input required maxLength={120} autoComplete="organization" {...field("business_name")} />
        </label>
        <PhoneField
          label="Your phone number"
          required
          autoComplete="tel"
          value={form.phone}
          onChange={(phone) => setForm({ ...form, phone })}
        />
      </div>
      <label>
        How can we check that you run it?
        <textarea
          required
          minLength={10}
          maxLength={1000}
          placeholder="For example: I’m the manager. You can write to me from the address on our website."
          {...field("proof")}
        />
      </label>
      <p className="muted">Only our team sees these details. We may call you to confirm.</p>
      <div className="actions">
        <Button disabled={busy}>{busy ? "Sending…" : "Send my request"}</Button>
      </div>
    </form>
  );
}
