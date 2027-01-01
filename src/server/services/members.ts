import "server-only";
import { and, count, desc, eq, exists, gt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import {
  favorites,
  memberActivity,
  owners,
  placeCards as cards,
  places,
  reviewReports,
  reviews,
} from "../db/schema";
import { AppError, notFound } from "../errors";

// What a signed-in member does for themselves.

export async function savedPlaces(actor: Actor) {
  const rows = await getDb()
    .select({ id: favorites.place_id })
    .from(favorites)
    .innerJoin(cards, eq(cards.id, favorites.place_id))
    .where(eq(favorites.user_id, actor.id));
  return rows.map((row) => row.id);
}
export async function mustBeVisible(db: Queries, placeId: string) {
  const [place] = await db.select({ id: cards.id }).from(cards).where(eq(cards.id, placeId));
  if (!place) throw notFound("Place");
}
async function mustNotManage(db: Queries, actor: Actor, placeId: string) {
  const [own] = await db
    .select({ id: places.id })
    .from(places)
    .innerJoin(owners, eq(owners.id, places.owner_id))
    .where(and(eq(places.id, placeId), eq(owners.user_id, actor.id)));
  if (own) throw new AppError(403, "not_allowed", "You can’t review a place you manage.");
}
export async function savePlace(actor: Actor, placeId: string) {
  const db = getDb();
  await mustBeVisible(db, placeId);
  await db
    .insert(favorites)
    .values({ user_id: actor.id, place_id: placeId })
    .onConflictDoNothing();
}
export async function unsavePlace(actor: Actor, placeId: string) {
  await getDb()
    .delete(favorites)
    .where(and(eq(favorites.user_id, actor.id), eq(favorites.place_id, placeId)));
}

const limits = { review: 10, report: 20, request: 5, photo: 60, booking: 10, pass: 5 };
export async function spendDailyLimit(db: Queries, actor: Actor, kind: keyof typeof limits) {
  // Parallel requests from one member take turns, so they cannot slip past the count.
  await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${actor.id}, 0))`);
  const [{ used }] = await db
    .select({ used: count() })
    .from(memberActivity)
    .where(
      and(
        eq(memberActivity.user_id, actor.id),
        eq(memberActivity.kind, kind),
        gt(memberActivity.created_at, sql`now() - interval '1 day'`),
      ),
    );
  if (used >= limits[kind])
    throw new AppError(
      429,
      "daily_limit",
      `You’ve reached today’s limit for ${kind === "pass" ? "passes" : `${kind}s`}. Please try again tomorrow.`,
    );
  await db.delete(memberActivity).where(
    and(
      eq(memberActivity.user_id, actor.id),
      sql`${memberActivity.created_at} < now() - interval '1 day'`,
    ),
  );
  await db.insert(memberActivity).values({ user_id: actor.id, kind });
}

const reviewText = {
  rating: z.number().int().min(1).max(5),
  body: z
    .string()
    .trim()
    .min(10, "Describe your visit in at least 10 characters.")
    .max(2000),
  display_name: z
    .string()
    .trim()
    .max(80)
    .nullish()
    .transform((name) => name || null),
};
export const reviewInput = z.strictObject(reviewText);
export const newReviewInput = z.strictObject({ place_id: z.uuid(), ...reviewText });

export async function writeReview(actor: Actor, input: z.infer<typeof newReviewInput>) {
  return getDb().transaction(async (tx) => {
    await mustBeVisible(tx, input.place_id);
    await mustNotManage(tx, actor, input.place_id);
    if (!actor.admin) await spendDailyLimit(tx, actor, "review");
    const [review] = await tx
      .insert(reviews)
      .values({ ...input, user_id: actor.id, status: actor.admin ? "published" : "pending" })
      .onConflictDoNothing()
      .returning();
    if (!review)
      throw new AppError(409, "already_exists", "You’ve already reviewed this place.");
    return review;
  });
}
export async function changeReview(actor: Actor, id: string, input: z.infer<typeof reviewInput>) {
  return getDb().transaction(async (tx) => {
    const [review] = await tx
      .select()
      .from(reviews)
      .where(
        and(
          eq(reviews.id, id),
          eq(reviews.user_id, actor.id),
          exists(tx.select({ id: cards.id }).from(cards).where(eq(cards.id, reviews.place_id))),
        ),
      )
      .for("update", { of: reviews });
    if (!review) throw notFound("Review");
    await mustNotManage(tx, actor, review.place_id);
    if (
      review.rating === input.rating &&
      review.body === input.body &&
      review.display_name === input.display_name
    )
      return review;
    if (!actor.admin) await spendDailyLimit(tx, actor, "review");
    // Changed text needs approval again.
    const [changed] = await tx
      .update(reviews)
      .set({ ...input, status: actor.admin ? "published" : "pending" })
      .where(eq(reviews.id, id))
      .returning();
    return changed;
  });
}
export async function removeReview(actor: Actor, id: string) {
  const own = actor.admin ? undefined : eq(reviews.user_id, actor.id);
  const removed = await getDb()
    .delete(reviews)
    .where(and(eq(reviews.id, id), own))
    .returning({ id: reviews.id });
  if (!removed.length) throw notFound("Review");
}

export const ownReviewsQuery = z.object({ place: z.uuid().optional() });
// Someone's latest reviews, whatever their status.
export async function ownReviews(actor: Actor, { place }: z.infer<typeof ownReviewsQuery>) {
  return getDb()
    .select({
      review: reviews,
      place: { id: cards.id, slug: cards.slug, name: cards.name },
    })
    .from(reviews)
    .innerJoin(cards, eq(cards.id, reviews.place_id))
    .where(
      and(eq(reviews.user_id, actor.id), place ? eq(reviews.place_id, place) : undefined),
    )
    .orderBy(desc(reviews.created_at), reviews.id)
    .limit(5);
}

export const reportInput = z.strictObject({
  reason: z.enum(["spam", "offensive", "untrue", "private"]),
});
export async function reportReview(
  actor: Actor,
  id: string,
  { reason }: z.infer<typeof reportInput>,
) {
  await getDb().transaction(async (tx) => {
    const [review] = await tx
      .select({ user_id: reviews.user_id })
      .from(reviews)
      .innerJoin(cards, eq(cards.id, reviews.place_id))
      .where(and(eq(reviews.id, id), eq(reviews.status, "published")));
    if (!review) throw notFound("Review");
    if (review.user_id === actor.id)
      throw new AppError(403, "not_allowed", "You can’t report your own review.");
    await spendDailyLimit(tx, actor, "report");
    // A second report by the same person changes nothing.
    await tx
      .insert(reviewReports)
      .values({ review_id: id, user_id: actor.id, reason })
      .onConflictDoNothing();
  });
}
