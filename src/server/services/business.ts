import "server-only";
import { and, desc, eq, gt, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { localTime } from "@/lib/booking";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import {
  bookingOffers,
  bookings,
  categories,
  neighborhoods,
  owners,
  passes,
  passPlans,
  placeCards as cards,
  placeRequests,
  places,
} from "../db/schema";
import { AppError, notFound } from "../errors";
import { isUpload, savePhoto } from "../photos";
import { mustBeVisible, spendDailyLimit } from "./members";
import { recentVisitors } from "./views";
import { line, ownerPlaceInput, phone, proposalInput, withVisitText } from "./place-input";

// What people who run a place do for themselves. They only ever reach their own.

// Our private notes about an owner are left out.
const ownerColumns = {
  id: owners.id,
  name: owners.name,
  email: owners.email,
  phone: owners.phone,
  suspended: owners.suspended,
  premium_until: owners.premium_until,
};
async function ownerOf(db: Queries, actor: Actor) {
  const [owner] = await db.select(ownerColumns).from(owners).where(eq(owners.user_id, actor.id));
  return owner ?? null;
}
const suspended = () =>
  new AppError(403, "suspended", "Your business is suspended. Contact us to find out why.");
// Suspended or not. Use this only for what they may still do then.
export async function anyOwner(db: Queries, actor: Actor) {
  const owner = await ownerOf(db, actor);
  if (!owner) throw new AppError(403, "no_business", "This account doesn’t manage a place yet.");
  return owner;
}
export async function activeOwner(db: Queries, actor: Actor) {
  const owner = await anyOwner(db, actor);
  if (owner.suspended) throw suspended();
  return owner;
}

const byName = sql`${places.name} collate "und-x-icu"`;
export async function business(actor: Actor) {
  const db = getDb();
  const owner = await ownerOf(db, actor);
  const [owned, visitors, requests] = await Promise.all([
    owner
      ? db.select().from(places).where(eq(places.owner_id, owner.id)).orderBy(byName, places.id)
      : [],
    owner ? recentVisitors(owner.id) : {},
    db
      .select({
        id: placeRequests.id,
        name: sql<string>`coalesce(${places.name}, ${placeRequests.proposal}->>'name')`,
        // Only pages that visitors can open get a link.
        slug: cards.slug,
        proposal: placeRequests.proposal,
        status: placeRequests.status,
        answer: placeRequests.answer,
        created_at: placeRequests.created_at,
      })
      .from(placeRequests)
      .leftJoin(places, eq(places.id, placeRequests.place_id))
      .leftJoin(cards, eq(cards.id, placeRequests.place_id))
      .where(eq(placeRequests.user_id, actor.id))
      .orderBy(desc(placeRequests.created_at), placeRequests.id)
      .limit(50),
  ]);
  return { owner, places: owned, visitors, requests };
}
// What a new place can be filed under.
export async function choices() {
  const db = getDb();
  const [kinds, areas] = await Promise.all([
    db
      .select()
      .from(categories)
      .orderBy(sql`${categories.name} collate "und-x-icu"`),
    db
      .select()
      .from(neighborhoods)
      .orderBy(neighborhoods.city, sql`${neighborhoods.name} collate "und-x-icu"`),
  ]);
  return { categories: kinds.map((kind) => kind.name), areas };
}

export const profileInput = z
  .strictObject({ name: line(120).min(1), email: z.email().max(254), phone })
  .partial()
  .refine((values) => Object.keys(values).length > 0, "Send something to change.");
export async function changeProfile(actor: Actor, input: z.infer<typeof profileInput>) {
  const db = getDb();
  const { id } = await activeOwner(db, actor);
  const [owner] = await db
    .update(owners)
    .set(input)
    .where(eq(owners.id, id))
    .returning(ownerColumns);
  return owner;
}

export const placeRequestInput = z
  .strictObject({
    place_id: z.uuid().optional(),
    proposal: proposalInput.optional(),
    business_name: line(120).min(1),
    phone,
    proof: line(1000).default(""),
  })
  .refine((input) => !input.place_id !== !input.proposal, "Choose a place, or describe a new one.")
  // A new page takes nothing from anyone. A listed one could be someone else’s.
  .refine((input) => !input.place_id || input.proof.length >= 10, {
    path: ["proof"],
    message: "Tell us in at least 10 characters.",
  });
// A photo elsewhere could be swapped for another one after we have seen it.
function mustBeUploads(photos: (string | undefined)[], known: string[] = []) {
  for (const src of photos)
    if (src && !known.includes(src) && !isUpload(src))
      throw new AppError(400, "invalid", "Upload your photos here instead of linking to them.");
}
export async function requestPlace(actor: Actor, input: z.infer<typeof placeRequestInput>) {
  const proposal = input.proposal && withVisitText(input.proposal);
  if (proposal) mustBeUploads([proposal.image, ...(proposal.visit.photos ?? [])]);
  return getDb().transaction(async (tx) => {
    if ((await ownerOf(tx, actor))?.suspended) throw suspended();
    if (input.place_id) {
      await mustBeVisible(tx, input.place_id);
      const [current] = await tx
        .select({ user_id: owners.user_id })
        .from(places)
        .innerJoin(owners, eq(owners.id, places.owner_id))
        .where(eq(places.id, input.place_id));
      if (current?.user_id === actor.id)
        throw new AppError(409, "already_yours", "You already manage this place.");
      if (current?.user_id)
        throw new AppError(
          409,
          "managed",
          "Someone already manages this place. If that’s wrong, contact us.",
        );
    }
    if (proposal && !(await canBeFiled(tx, proposal)))
      throw new AppError(400, "invalid", "Choose a category and neighborhood from the lists.");
    if (!actor.admin) await spendDailyLimit(tx, actor, "request");
    const [request] = await tx
      .insert(placeRequests)
      .values({ ...input, proposal, user_id: actor.id })
      .onConflictDoNothing()
      .returning({ id: placeRequests.id, status: placeRequests.status });
    if (!request)
      throw new AppError(
        409,
        "already_exists",
        "You’ve already asked for this place. We’ll answer soon.",
      );
    return request;
  });
}
export async function canBeFiled(
  db: Queries,
  { category, city, neighborhood }: { category: string; city: string; neighborhood: string },
) {
  const [found] = await db
    .select({ name: categories.name })
    .from(categories)
    .innerJoin(
      neighborhoods,
      and(eq(neighborhoods.city, city), eq(neighborhoods.name, neighborhood)),
    )
    .where(eq(categories.name, category));
  return !!found;
}
export async function withdrawRequest(actor: Actor, id: string) {
  const removed = await getDb()
    .delete(placeRequests)
    .where(
      and(
        eq(placeRequests.id, id),
        eq(placeRequests.user_id, actor.id),
        eq(placeRequests.status, "pending"),
      ),
    )
    .returning({ id: placeRequests.id });
  if (!removed.length) throw notFound("Request");
}

// Changes show at once. The page then says when its business last updated it.
export async function changeOwnPlace(
  actor: Actor,
  placeId: string,
  input: z.infer<typeof ownerPlaceInput>,
) {
  return getDb().transaction(async (tx) => {
    const owner = await activeOwner(tx, actor);
    const [place] = await tx
      .select()
      .from(places)
      .where(and(eq(places.id, placeId), eq(places.owner_id, owner.id)))
      .for("update");
    if (!place) throw notFound("Place");
    mustBeUploads(
      [input.image, ...(input.visit?.photos ?? [])],
      [place.image, ...(place.visit?.photos ?? [])],
    );
    const franchise = place.visit?.franchise;
    const [changed] = await tx
      .update(places)
      .set({
        ...withVisitText({
          ...input,
          ...(input.visit && { visit: { ...input.visit, ...(franchise && { franchise }) } }),
        }),
        owner_updated_at: new Date(),
      })
      .where(eq(places.id, placeId))
      .returning();
    return changed;
  });
}
// People who booked, or paid for a pass, must not lose the business they are going to.
export async function isExpected(userId: string) {
  const db = getDb();
  const [pass] = await db
    .select({ id: passes.id })
    .from(passes)
    .innerJoin(passPlans, eq(passPlans.id, passes.plan_id))
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .innerJoin(owners, eq(owners.id, places.owner_id))
    .where(
      and(
        eq(owners.user_id, userId),
        eq(passes.status, "active"),
        gte(passes.valid_until, localTime(new Date()).date),
      ),
    )
    .limit(1);
  if (pass) return true;
  const [found] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .innerJoin(bookingOffers, eq(bookingOffers.id, bookings.offer_id))
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .innerJoin(owners, eq(owners.id, places.owner_id))
    .where(
      and(
        eq(owners.user_id, userId),
        eq(bookings.status, "confirmed"),
        gt(bookings.ends_at, sql`now()`),
      ),
    )
    .limit(1);
  return !!found;
}
// Enough for one profile. Anyone with an account can send these, before we have confirmed them.
const firstPhotos = 25;
export async function saveOwnPhoto(actor: Actor, request: Request) {
  await getDb().transaction(async (tx) => {
    const owner = await ownerOf(tx, actor);
    if (owner?.suspended) throw suspended();
    if (!actor.admin) await spendDailyLimit(tx, actor, "photo", owner ? undefined : firstPhotos);
  });
  return savePhoto(request);
}
