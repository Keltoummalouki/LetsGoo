import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { casablancaDate } from "@/lib/deal-schedule";
import { viewDays } from "@/lib/business";
import type { Actor } from "../auth";
import { getDb } from "../db/client";
import { owners, placeCards as cards, places, placeViews, placeVisitors } from "../db/schema";
import { notFound } from "../errors";
import { visitorCode } from "../visitor";

// How many people look at a place. Only its business sees the totals.

export async function countView(slug: string, visitor: string, actor: Actor | null) {
  const db = getDb();
  const [place] = await db
    .select({ id: cards.id, manager: owners.user_id })
    .from(cards)
    .innerJoin(places, eq(places.id, cards.id))
    .leftJoin(owners, eq(owners.id, places.owner_id))
    .where(eq(cards.slug, slug));
  if (!place) throw notFound("Place");
  // People who work on the page are not its visitors.
  if (actor && (actor.admin || actor.id === place.manager)) return;
  const day = casablancaDate();
  await db.transaction(async (tx) => {
    const [first] = await tx
      .insert(placeVisitors)
      .values({ place_id: place.id, day, code: visitorCode(visitor, place.id, day) })
      .onConflictDoNothing()
      .returning({ day: placeVisitors.day });
    if (!first) return;
    await tx
      .insert(placeViews)
      .values({ place_id: place.id, day, visitors: 1 })
      .onConflictDoUpdate({
        target: [placeViews.place_id, placeViews.day],
        set: { visitors: sql`${placeViews.visitors} + 1` },
      });
  });
}
// The codes only stop someone from counting twice on the same day.
export async function forgetVisitors() {
  await getDb().delete(placeVisitors).where(lt(placeVisitors.day, casablancaDate()));
}
// The places of one owner that had visitors lately, by id.
export async function recentVisitors(ownerId: string): Promise<Record<string, number>> {
  const first = casablancaDate(new Date(Date.now() - (viewDays - 1) * 86_400_000));
  const rows = await getDb()
    .select({ id: placeViews.place_id, visitors: sql<number>`sum(${placeViews.visitors})::int` })
    .from(placeViews)
    .innerJoin(places, eq(places.id, placeViews.place_id))
    .where(and(eq(places.owner_id, ownerId), gte(placeViews.day, first)))
    .groupBy(placeViews.place_id);
  return Object.fromEntries(rows.map((row) => [row.id, row.visitors]));
}
