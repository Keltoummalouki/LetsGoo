"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Trash2 } from "lucide-react";
import { adminHref, plural } from "@/lib/admin";
import { matches } from "@/lib/discovery";
import type { Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { ConfirmButton, SearchBox, useAction } from "./parts";

export function Reviews({
  places,
  placeId,
}: {
  places: Place[];
  placeId: string;
}) {
  const { reviews, reload } = useCatalog();
  const router = useRouter();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("");
  const shown = reviews.filter(
    (r) =>
      (!placeId || r.place_id === placeId) &&
      (!rating || r.rating === Number(rating)) &&
      matches(search, r.body, r.display_name),
  );
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox label="Search reviews" value={search} onChange={setSearch} />
        <Dropdown
          aria-label="Place"
          value={placeId}
          onChange={(e) =>
            router.replace(adminHref("reviews", { place: e.target.value }), {
              scroll: false,
            })
          }
        >
          <option value="">All places</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Dropdown>
        <Dropdown
          aria-label="Rating"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        >
          <option value="">Any rating</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {plural(n, "star")}
            </option>
          ))}
        </Dropdown>
      </div>
      <p className="desk-count" role="status">
        {plural(shown.length, "review")}
      </p>
      <div className="desk-rows">
        {shown.map((r) => {
          const place = places.find((p) => p.id === r.place_id);
          return (
            <article className="desk-row" key={r.id}>
              <div className="desk-row-main">
                <h3>
                  {place ? (
                    <Link href={`/places/${place.slug}`}>{place.name}</Link>
                  ) : (
                    "Removed place"
                  )}
                </h3>
                <p>
                  <span className="desk-stars">
                    <Star size={14} fill="currentColor" aria-hidden="true" />{" "}
                    {r.rating}/5
                  </span>{" "}
                  · {r.display_name || "Anonymous visitor"} ·{" "}
                  {new Date(r.created_at).toLocaleDateString("en-GB")}
                </p>
                <p className="desk-quote">{r.body}</p>
              </div>
              <div className="desk-row-actions">
                <ConfirmButton
                  icon={<Trash2 size={16} />}
                  label="Delete"
                  name={`review of ${place?.name ?? "removed place"}`}
                  question="Delete this review for good?"
                  confirm="Delete review"
                  onConfirm={async () => {
                    if (
                      await act(
                        supabase!.from("reviews").delete().eq("id", r.id),
                        "Review deleted.",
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
          No reviews match. Try another place or rating.
        </p>
      )}
    </section>
  );
}
