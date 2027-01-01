"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { get, send } from "@/lib/api";
import { businessHref, explain, type Choices, type Profile } from "@/lib/business";
import { defaultCity } from "@/lib/data";
import { emptyFilters } from "@/lib/discovery";
import { useCatalog, useCatalogData } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PlaceImage } from "@/components/place-card";
import { SearchBox, useAction } from "@/components/admin/parts";
import { Button } from "@/components/ui/button";

type Props = {
  // The owner so far, if they already manage a place.
  owner: Profile | null;
  onSent: () => Promise<void>;
};
const start = { section: "add" };

// Someone finds their place, or describes a new one, and says how we can check.
export function RequestPlace({ choice, ...props }: Props & { choice: string }) {
  if (choice === "new") return <NewPlace {...props} />;
  if (choice) return <ListedPlace key={choice} slug={choice} {...props} />;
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
    <Link className="button button-ghost back-to-search" href={businessHref(start)}>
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
          <RequestForm subject={() => ({ place_id: found.place.id })} {...props} />
        </>
      )}
    </section>
  );
}

function NewPlace(props: Props) {
  const { data, failed, retry } = useCatalogData("choices", () =>
    get<Choices>("/business/choices"),
  );
  return (
    <section className="desk-panel">
      <BackToSearch />
      <h2>Add your place</h2>
      {failed ? (
        <LoadProblem what="the categories" onRetry={retry} />
      ) : data ? (
        <NewPlaceForm choices={data} {...props} />
      ) : (
        <LoadingSkeleton label="Loading the form" />
      )}
    </section>
  );
}
function NewPlaceForm({ choices, ...props }: Props & { choices: Choices }) {
  const cities = [...new Set(choices.areas.map((area) => area.city))];
  const areasOf = (city: string) =>
    choices.areas.filter((area) => area.city === city).map((area) => area.name);
  const [place, setPlace] = useState({
    name: "",
    category: "",
    city: cities.includes(defaultCity) ? defaultCity : (cities[0] ?? ""),
    neighborhood: "",
    address: "",
  });
  const set = (part: Partial<typeof place>) => setPlace((p) => ({ ...p, ...part }));
  return (
    <RequestForm subject={() => ({ proposal: place })} {...props}>
      <label>
        Name of the place
        <input
          required
          maxLength={160}
          value={place.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <label>
        Category
        <Dropdown
          required
          value={place.category}
          onChange={(e) => set({ category: e.target.value })}
        >
          <option value="">Choose a category</option>
          {choices.categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Dropdown>
      </label>
      <label>
        City
        <Dropdown
          value={place.city}
          onChange={(e) => set({ city: e.target.value, neighborhood: "" })}
        >
          {cities.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Dropdown>
      </label>
      <label>
        Neighborhood
        <Dropdown
          required
          value={place.neighborhood}
          onChange={(e) => set({ neighborhood: e.target.value })}
        >
          <option value="">Choose a neighborhood</option>
          {areasOf(place.city).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Dropdown>
      </label>
      <label>
        Address
        <input
          required
          maxLength={500}
          value={place.address}
          onChange={(e) => set({ address: e.target.value })}
        />
      </label>
    </RequestForm>
  );
}

function RequestForm({
  owner,
  onSent,
  subject,
  children,
}: Props & { subject: () => object; children?: React.ReactNode }) {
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
          send("POST", "/business/requests", { ...subject(), ...form }),
          "Request sent. We’ll email you our answer.",
        );
        if (sent) {
          await onSent();
          router.push(businessHref(owner ? start : {}));
        } else setBusy(false);
      }}
    >
      <div className="form-grid">
        {children}
        <label>
          Business name
          <input required maxLength={120} autoComplete="organization" {...field("business_name")} />
        </label>
        <label>
          Your phone number
          <input required type="tel" maxLength={40} autoComplete="tel" {...field("phone")} />
        </label>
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
