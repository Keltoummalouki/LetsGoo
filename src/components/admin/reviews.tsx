"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Flag, Star, Trash2 } from "lucide-react";
import { adminHref, plural } from "@/lib/admin";
import { matches } from "@/lib/discovery";
import { reportReasons, type Place, type Review, type ReviewStatus } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { Button } from "@/components/ui/button";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";

const statuses = {
  pending: { label: "Waiting for approval", tone: "warn" },
  published: { label: "Published", tone: "on" },
  hidden: { label: "Hidden", tone: "off" },
} as const;
const statusOf = (review: Review): ReviewStatus => review.status ?? "published";

export function Reviews({
  places,
  placeId,
  status,
}: {
  places: Place[];
  placeId: string;
  status: string;
}) {
  const { reviews, reports, reload, catalog } = useCatalog();
  const router = useRouter();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("");
  const [busy, setBusy] = useState("");
  const reportsOf = (review: Review) =>
    reports.filter((report) => report.review_id === review.id);
  const filter = (part: { place?: string; status?: string }) =>
    router.replace(adminHref("reviews", { place: placeId, status, ...part }), {
      scroll: false,
    });
  async function run(review: Review, request: Parameters<typeof act>[0], done: string) {
    setBusy(review.id);
    if (await act(request, done)) await reload();
    setBusy("");
  }
  const moderate = (review: Review, next: ReviewStatus, done: string) =>
    run(
      review,
      supabase!.from("reviews").update({ status: next }).eq("id", review.id),
      done,
    );
  const shown = reviews.filter(
    (r) =>
      (!status ||
        (status === "reported" ? reportsOf(r).length > 0 : statusOf(r) === status)) &&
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
            filter({ place: e.target.value })
          }
        >
          <option value="">All places</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Dropdown>
        {catalog?.moderated && (
          <Dropdown
            aria-label="Status"
            value={status}
            onChange={(e) => filter({ status: e.target.value })}
          >
            <option value="">Any status</option>
            {Object.entries(statuses).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            <option value="reported">Reported</option>
          </Dropdown>
        )}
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
          const current = statusOf(r);
          const about = `review of ${place?.name ?? "removed place"}`;
          const complaints = reportsOf(r);
          const reasons = [...new Set(complaints.map((c) => reportReasons[c.reason]))];
          return (
            <article className="desk-row" key={r.id}>
              <div className="desk-row-main">
                <h3>
                  {place ? (
                    <Link href={`/places/${place.slug}`}>{place.name}</Link>
                  ) : (
                    "Removed place"
                  )}{" "}
                  <Status tone={statuses[current].tone}>{statuses[current].label}</Status>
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
                {complaints.length > 0 && (
                  <p className="desk-report">
                    <Flag size={15} aria-hidden="true" />{" "}
                    {plural(complaints.length, "report")}: {reasons.join(", ")}
                  </p>
                )}
              </div>
              <div className="desk-row-actions">
                {current !== "published" && (
                  <Button
                    variant="ghost"
                    aria-label={`Approve ${about}`}
                    disabled={busy === r.id}
                    onClick={() => void moderate(r, "published", "Review published.")}
                  >
                    <Check size={16} aria-hidden="true" /> Approve
                  </Button>
                )}
                {catalog?.moderated && current !== "hidden" && (
                  <Button
                    variant="ghost"
                    aria-label={`Hide ${about}`}
                    disabled={busy === r.id}
                    onClick={() =>
                      void moderate(r, "hidden", "Review hidden from visitors.")
                    }
                  >
                    <EyeOff size={16} aria-hidden="true" /> Hide
                  </Button>
                )}
                {complaints.length > 0 && (
                  <Button
                    variant="ghost"
                    aria-label={`Dismiss reports on ${about}`}
                    disabled={busy === r.id}
                    onClick={() =>
                      void run(
                        r,
                        supabase!.from("review_reports").delete().eq("review_id", r.id),
                        "Reports dismissed.",
                      )
                    }
                  >
                    <Flag size={16} aria-hidden="true" /> Dismiss reports
                  </Button>
                )}
                <ConfirmButton
                  icon={<Trash2 size={16} />}
                  label="Delete"
                  name={about}
                  question="Delete this review?"
                  detail="It can’t be undone."
                  confirm="Delete review"
                  danger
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
          No reviews match. Try another place, status or rating.
        </p>
      )}
    </section>
  );
}
