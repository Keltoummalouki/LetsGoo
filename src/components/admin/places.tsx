"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  MessageSquare,
  Pencil,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import { adminHref, defaultCity, plural } from "@/lib/admin";
import { matches } from "@/lib/discovery";
import type { Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PlaceImage } from "@/components/place-card";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";
import { PlaceForm } from "./place-form";
import type { Directory } from "./use-directory";

const filters: Record<string, { label: string; test: (p: Place) => boolean }> =
  {
    published: { label: "Published", test: (p) => p.published },
    draft: { label: "Drafts", test: (p) => !p.published },
    "no-photo": { label: "No photo", test: (p) => !p.image },
    "no-price": { label: "No price", test: (p) => p.price === null },
  };
const priceText = (price: number | null) =>
  price === null
    ? "Price not confirmed"
    : price === 0
      ? "Free"
      : `From ${price} MAD`;

export function Places({
  places,
  directory,
  edit,
  status,
}: {
  places: Place[];
  directory: Directory;
  edit: string;
  status: string;
}) {
  const { deals, reviews, reload } = useCatalog();
  const router = useRouter();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const editing = places.find((p) => p.id === edit);
  if (edit === "new" || editing) {
    if (directory.status !== "ready")
      return <LoadingSkeleton label="Loading the place form" />;
    if (!directory.categories.length || !directory.areas.length)
      return (
        <section className="desk-panel">
          <h2>Two things first</h2>
          <p>A place needs at least one category and one neighborhood.</p>
          <div className="actions">
            <Link
              className="button button-primary"
              href={adminHref("categories")}
            >
              Categories
            </Link>
            <Link
              className="button button-outline"
              href={adminHref("locations")}
            >
              Locations
            </Link>
          </div>
        </section>
      );
    return (
      <PlaceForm
        key={edit}
        place={editing}
        places={places}
        directory={directory}
      />
    );
  }
  const shown = places.filter(
    (p) =>
      (!status || (filters[status]?.test(p) ?? true)) &&
      (!category || p.category === category) &&
      matches(search, p.name, p.neighborhood, p.city, p.address),
  );
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox label="Search places" value={search} onChange={setSearch} />
        <Dropdown
          aria-label="Status"
          value={status}
          onChange={(e) =>
            router.replace(adminHref("places", { status: e.target.value }), {
              scroll: false,
            })
          }
        >
          <option value="">Any status</option>
          {Object.entries(filters).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Dropdown>
        <Dropdown
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {directory.categories.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Dropdown>
        <Link
          className="button button-primary"
          href={adminHref("places", { edit: "new" })}
        >
          <Plus size={17} aria-hidden="true" /> Add place
        </Link>
      </div>
      <p className="desk-count" role="status">
        {plural(shown.length, "place")}
      </p>
      <div className="desk-rows">
        {shown.map((p) => {
          const owner = directory.owners.find((o) => o.id === p.owner_id);
          const placeDeals = deals.filter((d) => d.place_id === p.id).length;
          const placeReviews = reviews.filter(
            (r) => r.place_id === p.id,
          ).length;
          const hidden = p.published && owner?.suspended;
          const city = p.city && p.city !== defaultCity ? `, ${p.city}` : "";
          return (
            <article className="desk-row" key={p.id}>
              <div className="desk-thumb">
                <PlaceImage src={p.image} sizes="90px" />
              </div>
              <div className="desk-row-main">
                <h3>
                  <Link href={`/places/${p.slug}`}>{p.name}</Link>{" "}
                  <Status tone={hidden ? "warn" : p.published ? "on" : "off"}>
                    {hidden
                      ? "Hidden, owner suspended"
                      : p.published
                        ? "Published"
                        : "Draft"}
                  </Status>
                </h3>
                <p>
                  {p.category} · {p.neighborhood}
                  {city} · {priceText(p.price)}
                </p>
                <p>{owner ? `Owner: ${owner.name}` : "No owner"}</p>
              </div>
              <div className="desk-row-actions">
                <Link
                  className="button button-ghost"
                  aria-label={`Edit ${p.name}`}
                  href={adminHref("places", { edit: p.id })}
                >
                  <Pencil size={16} aria-hidden="true" /> Edit
                </Link>
                <Link
                  className="button button-ghost"
                  aria-label={`Add a deal to ${p.name}`}
                  href={adminHref("deals", { edit: "new", place: p.id })}
                >
                  <Tag size={16} aria-hidden="true" /> Add deal
                </Link>
                {placeDeals > 0 && (
                  <Link
                    className="button button-ghost"
                    aria-label={`${plural(placeDeals, "deal")} at ${p.name}`}
                    href={adminHref("deals", { place: p.id })}
                  >
                    {plural(placeDeals, "deal")}
                  </Link>
                )}
                <Link
                  className="button button-ghost"
                  aria-label={`${plural(placeReviews, "review")} of ${p.name}`}
                  href={adminHref("reviews", { place: p.id })}
                >
                  <MessageSquare size={16} aria-hidden="true" />{" "}
                  {plural(placeReviews, "review")}
                </Link>
                <ConfirmButton
                  icon={p.published ? <EyeOff size={16} /> : <Eye size={16} />}
                  label={p.published ? "Unpublish" : "Publish"}
                  name={p.name}
                  question={
                    p.published
                      ? `Hide ${p.name} from visitors?`
                      : `Show ${p.name} to visitors?`
                  }
                  confirm={p.published ? "Unpublish" : "Publish"}
                  onConfirm={async () => {
                    if (
                      await act(
                        supabase!
                          .from("places")
                          .update({ published: !p.published })
                          .eq("id", p.id),
                        p.published
                          ? `${p.name} is hidden.`
                          : `${p.name} is published.`,
                      )
                    )
                      await reload();
                  }}
                />
                <ConfirmButton
                  icon={<Trash2 size={16} />}
                  label="Delete"
                  name={p.name}
                  question={`Delete ${p.name}?`}
                  detail={`This also deletes its ${plural(placeReviews, "review")} and ${plural(placeDeals, "deal")}. It can’t be undone.`}
                  confirm="Delete place"
                  danger
                  onConfirm={async () => {
                    if (
                      await act(
                        supabase!.from("places").delete().eq("id", p.id),
                        `${p.name} deleted.`,
                      )
                    )
                      await reload();
                  }}
                />
              </div>
            </article>
          );
        })}
      </div>
      {!shown.length && (
        <p className="desk-empty">
          {places.length
            ? "No places match. Try another status or category."
            : "Your first place will appear here."}
        </p>
      )}
    </section>
  );
}
