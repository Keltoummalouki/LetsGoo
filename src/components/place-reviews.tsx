"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Flag, Star, Trash2 } from "lucide-react";
import { reviewsPerPage } from "@/lib/catalog";
import { reportReasons, type Report, type Review } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog, useCatalogData } from "./catalog-provider";
import { Dropdown } from "./dropdown";
import { LoadProblem } from "./loading-skeleton";
import { SignInLink } from "./sign-in-link";
import { Button } from "./ui/button";
import { useConfirm } from "./use-confirm";

function ReviewEditor({
  placeId,
  userId,
  existing,
}: {
  placeId: string;
  userId: string;
  existing: Review | undefined;
}) {
  const { reload, setNotice, catalog, admin } = useCatalog();
  const [body, setBody] = useState(existing?.body ?? "");
  const [rating, setRating] = useState(existing?.rating ?? 5);
  const [name, setName] = useState(existing?.display_name ?? "");
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const checked = catalog?.moderated && !admin;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    if (body.trim().length < 10) {
      setErrorText("Describe your visit in at least 10 characters.");
      return;
    }
    setErrorText("");
    setBusy(true);
    const review = { rating, body: body.trim(), display_name: name.trim() || null };
    try {
      const { error } = existing
        ? await supabase.from("reviews").update(review).eq("id", existing.id)
        : await supabase
            .from("reviews")
            .insert({ ...review, place_id: placeId, user_id: userId });
      if (error)
        throw new Error(
          error.code === "23505"
            ? "You’ve already reviewed this place. Reload the page to edit your review."
            : error.message,
        );
      setNotice(
        checked
          ? "Thanks! Your review will appear once our team has checked it."
          : "Your review was published as a community report.",
      );
      await reload();
    } catch (e) {
      setErrorText(
        e instanceof Error
          ? e.message
          : "Could not send your review. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <h3>{existing ? "Update your review" : "How was your visit?"}</h3>
      <fieldset>
        <legend>Rating</legend>
        <div className="review-stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="star-choice">
              <input
                type="radio"
                name="rating"
                aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                checked={rating === n}
                onChange={() => setRating(n)}
              />
              <Star aria-hidden="true" fill={rating >= n ? "currentColor" : "none"} />
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Public name (optional)
        <input
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          placeholder="Leave blank for an anonymous review"
        />
      </label>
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
      <small>
        {checked && "Our team checks each review before it appears. "}
        Your review and public name are then visible to everyone.{" "}
        <Link className="text-link" href="/privacy">
          How we use your data
        </Link>
      </small>
      <small id="review-length">
        At least 10 characters · {body.trim().length}/2000
      </small>
      {errorText && <p role="alert">{errorText}</p>}
      <Button disabled={busy}>
        <Check size={16} />
        {busy ? "Sending…" : existing ? "Update review" : "Send review"}
      </Button>
    </form>
  );
}

function ReportButton({ review }: { review: Review }) {
  const { user, setNotice } = useCatalog();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Report["reason"]>("spam");
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const author = review.display_name || "Anonymous visitor";
  if (!user)
    return (
      <SignInLink
        className="button button-ghost"
        section="reviews"
        aria-label={`Sign in to report the review by ${author}`}
      >
        <Flag size={16} aria-hidden="true" /> Report
      </SignInLink>
    );
  if (!open)
    return (
      <Button
        variant="ghost"
        aria-label={`Report the review by ${author}`}
        onClick={() => setOpen(true)}
      >
        <Flag size={16} aria-hidden="true" /> Report
      </Button>
    );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setErrorText("");
    try {
      const { error } = await supabase
        .from("review_reports")
        .insert({ review_id: review.id, reason });
      // A second report by the same person changes nothing.
      if (error && error.code !== "23505") throw new Error(error.message);
      setNotice("Thanks. Our team will look at this review.");
      setOpen(false);
    } catch (e) {
      setErrorText(
        e instanceof Error ? e.message : "Could not send your report. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="report-form" onSubmit={submit}>
      <label>
        What’s wrong with this review?
        <Dropdown
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value as Report["reason"])}
        >
          {Object.entries(reportReasons).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Dropdown>
      </label>
      {errorText && <p role="alert">{errorText}</p>}
      <div className="actions">
        <Button disabled={busy}>{busy ? "Sending…" : "Send report"}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ReviewBody({ review }: { review: Review }) {
  return (
    <>
      <div>
        <strong>
          <span
            className="review-stars"
            role="img"
            aria-label={`${review.rating} out of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={16} fill={n <= review.rating ? "currentColor" : "none"} />
            ))}
          </span>{" "}
          {review.display_name || "Anonymous visitor"}
        </strong>
        <span>{new Date(review.created_at).toLocaleDateString("en-GB")}</span>
      </div>
      <p>{review.body}</p>
    </>
  );
}

const ownStatus = {
  pending: "Waiting for approval. Only you can see it for now.",
  hidden: "Our team has hidden this review. You can change it and send it again.",
  published: "",
};

export function PlaceReviews({
  placeId,
  count,
  demo,
}: {
  placeId: string;
  count: number;
  demo: boolean;
}) {
  const { catalog, user, reload, setNotice } = useCatalog();
  const ask = useConfirm();
  const [pages, setPages] = useState(1);
  const list = useCatalogData(`reviews:${placeId}:${pages}`, async (source) => {
    const batches = await Promise.all(
      Array.from({ length: pages }, (_, i) =>
        source.reviews(placeId, i * reviewsPerPage),
      ),
    );
    return {
      items: batches.flatMap((batch) => batch.items),
      more: batches[batches.length - 1].more,
    };
  });
  const mine = useCatalogData(`own:${placeId}:${user?.id ?? ""}`, async (source) =>
    user ? source.ownReview(placeId, user.id) : null,
  );
  const own = user && mine.data?.user_id === user.id ? mine.data : undefined;
  const others = (list.data?.items ?? []).filter((r) => r.user_id !== user?.id);
  const status = own && ownStatus[own.status ?? "published"];

  async function removeReview(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) setNotice(error.message);
    else await reload();
  }
  return (
    <section id="reviews">
      <h2>
        Reviews <span className="count">{count}</span>
      </h2>
      <p className="muted">
        Visitor reports are personal experiences and have not been verified by
        LetsGoo.
      </p>
      {own && (
        <article className="review" aria-label="Your review">
          <ReviewBody review={own} />
          {status && <p className="review-status">{status}</p>}
          <Button
            variant="ghost"
            aria-haspopup="dialog"
            onClick={() =>
              void ask({
                title: "Delete your review?",
                detail: "It can’t be undone.",
                confirm: "Delete review",
                danger: true,
                run: () => removeReview(own.id),
              })
            }
          >
            <Trash2 size={16} /> Delete my review
          </Button>
        </article>
      )}
      {others.map((review) => (
        <article className="review" key={review.id}>
          <ReviewBody review={review} />
          {catalog?.moderated && <ReportButton review={review} />}
        </article>
      ))}
      {list.data?.more && (
        <Button
          variant="outline"
          disabled={list.loading}
          onClick={() => setPages(pages + 1)}
        >
          {list.loading ? "Loading…" : "Show more reviews"}
        </Button>
      )}
      {list.failed ? (
        <LoadProblem what="the reviews" onRetry={list.retry} />
      ) : (
        !own &&
        !others.length && (
          <p>
            {list.loading
              ? "Loading reviews…"
              : "No reviews yet. Be the first to share something useful."}
          </p>
        )
      )}
      {demo ? (
        <p className="muted">Reviews are available on real listings.</p>
      ) : user ? (
        (own || !mine.loading) && (
          <ReviewEditor
            key={`${placeId}:${user.id}:${own?.id ?? "new"}`}
            placeId={placeId}
            userId={user.id}
            existing={own}
          />
        )
      ) : (
        <p className="muted">
          <SignInLink section="reviews">Sign in to share your experience →</SignInLink>
        </p>
      )}
    </section>
  );
}
