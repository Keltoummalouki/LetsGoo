import "server-only";
import { and, asc, desc, eq, exists, gt, gte, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { addDays, localTime, steps, whenOf, type Schedule } from "@/lib/booking";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import { bookingOffers, bookings, placeClosures, places, users } from "../db/schema";
import { postEmail } from "../email";
import { env } from "../env";
import { AppError, notFound } from "../errors";
import {
  addBooking,
  bookingSummary,
  ownBookingInput,
  ownOffer,
  takeTurn,
  times,
  type timesQuery,
} from "./bookings";
import { activeOwner, anyOwner } from "./business";
import { line, schedule, withVisitText } from "./place-input";

// What owners sell, when, and who booked it. They only ever reach their own places.

export async function ownPlace(db: Queries, ownerId: string, id: string) {
  const [place] = await db
    .select({ id: places.id, visit: places.visit })
    .from(places)
    .where(and(eq(places.id, id), eq(places.owner_id, ownerId)));
  if (!place) throw notFound("Place");
  return place;
}

const count = (max: number) => z.number().int().min(1).max(max);
// No defaults here: a partial change must not reset what it leaves out.
const offerFields = {
  name: line(120).min(1, "Enter a name."),
  description: line(1000).optional(),
  capacity: count(1000),
  max_people: count(100),
  rates: z
    .array(
      z.strictObject({
        minutes: z
          .number()
          .int()
          .min(15)
          .max(24 * 60),
        price: z
          .number()
          .min(0)
          .max(1_000_000)
          .transform((price) => Math.round(price * 100) / 100),
      }),
    )
    .min(1, "Add a duration and its price.")
    .max(6)
    .refine(
      (rates) => new Set(rates.map((r) => r.minutes)).size === rates.length,
      "Use each duration once.",
    )
    .transform((rates) => rates.sort((a, b) => a.minutes - b.minutes)),
  schedule: schedule.nullable().optional(),
  step_minutes: z.literal([...steps]).optional(),
  notice_minutes: z
    .number()
    .int()
    .min(0)
    .max(14 * 24 * 60)
    .optional(),
  active: z.boolean().optional(),
};
export const offerInput = z.strictObject({
  place_id: z.uuid(),
  price_per: z.enum(["person", "group"]),
  ...offerFields,
});
// The place and the kind of price stay: bookings already count on them.
export const offerChange = z
  .strictObject(offerFields)
  .partial()
  .refine((values) => Object.keys(values).length > 0, "Send something to change.");

function checkOffer(
  offer: { price_per: string; capacity: number; max_people: number; schedule?: Schedule | null },
  placeSchedule: Schedule | undefined,
) {
  if (offer.price_per === "person" && offer.max_people > offer.capacity)
    throw new AppError(400, "invalid", "One booking can’t be larger than the capacity.");
  // The same rules as the opening hours of a page.
  if (offer.schedule) withVisitText({ visit: { schedule: offer.schedule } });
  const open = offer.schedule ?? placeSchedule;
  if (!open || !Object.keys(open).length)
    throw new AppError(
      400,
      "invalid",
      "Choose when it’s available, or set the opening hours of the place first.",
    );
}

export async function ownOffers(actor: Actor) {
  const db = getDb();
  const { id } = await anyOwner(db, actor);
  const today = localTime(new Date()).date;
  const [offers, closures] = await Promise.all([
    db
      .select({
        offer: bookingOffers,
        coming: db.$count(
          bookings,
          and(
            eq(bookings.offer_id, bookingOffers.id),
            eq(bookings.status, "confirmed"),
            gt(bookings.ends_at, sql`now()`),
          ),
        ),
      })
      .from(bookingOffers)
      .innerJoin(places, eq(places.id, bookingOffers.place_id))
      .where(eq(places.owner_id, id))
      .orderBy(asc(bookingOffers.created_at), bookingOffers.id),
    db
      .select({ place_id: placeClosures.place_id, day: placeClosures.day })
      .from(placeClosures)
      .innerJoin(places, eq(places.id, placeClosures.place_id))
      .where(and(eq(places.owner_id, id), gte(placeClosures.day, today)))
      .orderBy(placeClosures.day),
  ]);
  return { offers: offers.map(({ offer, coming }) => ({ ...offer, coming })), closures };
}
export async function addOffer(actor: Actor, input: z.infer<typeof offerInput>) {
  const db = getDb();
  const { id } = await activeOwner(db, actor);
  const place = await ownPlace(db, id, input.place_id);
  checkOffer(input, place.visit?.schedule);
  const [offer] = await db.insert(bookingOffers).values(input).returning();
  return offer;
}
export async function changeOffer(actor: Actor, id: string, input: z.infer<typeof offerChange>) {
  return getDb().transaction(async (tx) => {
    const owner = await activeOwner(tx, actor);
    await takeTurn(tx, id);
    const { offer, place } = await ownOffer(tx, owner.id, id);
    // Pausing always works, even once the place has no hours anymore.
    if (Object.keys(input).some((key) => key !== "active") || input.active)
      checkOffer({ ...offer, ...input }, place.visit?.schedule);
    const [changed] = await tx
      .update(bookingOffers)
      .set(input)
      .where(eq(bookingOffers.id, id))
      .returning();
    return changed;
  });
}
export async function removeOffer(actor: Actor, id: string) {
  await getDb().transaction(async (tx) => {
    const owner = await activeOwner(tx, actor);
    await takeTurn(tx, id);
    await ownOffer(tx, owner.id, id);
    if (await tx.$count(bookings, eq(bookings.offer_id, id)))
      throw new AppError(
        409,
        "in_use",
        "People have booked this offer, so it can’t be deleted. Pause it instead.",
      );
    await tx.delete(bookingOffers).where(eq(bookingOffers.id, id));
  });
}
export async function ownTimes(actor: Actor, id: string, query: z.infer<typeof timesQuery>) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  return times(await ownOffer(db, owner.id, id), query, "business");
}

const bookedOn = (day: string) =>
  sql`(${bookings.starts_at} at time zone 'Africa/Casablanca')::date = ${day}`;
// A day off stops new bookings. The ones already made stay until the owner cancels them.
export async function closeDay(actor: Actor, placeId: string, day: string) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  await ownPlace(db, owner.id, placeId);
  const today = localTime(new Date()).date;
  if (day < today || day > addDays(today, 366))
    throw new AppError(400, "invalid", "Choose a day in the coming year.");
  await db.insert(placeClosures).values({ place_id: placeId, day }).onConflictDoNothing();
  const [{ booked }] = await db
    .select({ booked: sql<number>`count(*)::int` })
    .from(bookings)
    .innerJoin(bookingOffers, eq(bookingOffers.id, bookings.offer_id))
    .where(
      and(eq(bookingOffers.place_id, placeId), eq(bookings.status, "confirmed"), bookedOn(day)),
    );
  return { booked };
}
export async function openDay(actor: Actor, placeId: string, day: string) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  await ownPlace(db, owner.id, placeId);
  await db
    .delete(placeClosures)
    .where(and(eq(placeClosures.place_id, placeId), eq(placeClosures.day, day)));
}

const perPage = 100;
export const bookingsQuery = z.object({
  view: z.enum(["coming", "past", "cancelled"]).default("coming"),
  place: z.uuid().optional(),
  date: z.iso.date().optional(),
});
// A suspended owner still sees who is coming, and can tell them not to.
export async function placeBookings(
  actor: Actor,
  { view, place, date }: z.infer<typeof bookingsQuery>,
) {
  const db = getDb();
  const owner = await anyOwner(db, actor);
  const over = sql`${bookings.ends_at} <= now()`;
  const rows = await db
    .select({
      id: bookings.id,
      code: bookings.code,
      offer_name: bookings.offer_name,
      starts_at: bookings.starts_at,
      ends_at: bookings.ends_at,
      people: bookings.people,
      price: bookings.price,
      name: bookings.name,
      phone: bookings.phone,
      note: bookings.note,
      status: bookings.status,
      cancelled_by: bookings.cancelled_by,
      cancel_reason: bookings.cancel_reason,
      checked_in_at: bookings.checked_in_at,
      place_name: places.name,
    })
    .from(bookings)
    .innerJoin(bookingOffers, eq(bookingOffers.id, bookings.offer_id))
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .where(
      and(
        eq(places.owner_id, owner.id),
        eq(bookings.status, view === "cancelled" ? "cancelled" : "confirmed"),
        view === "coming" ? sql`not (${over})` : view === "past" ? over : undefined,
        place ? eq(places.id, place) : undefined,
        date ? bookedOn(date) : undefined,
      ),
    )
    .orderBy(view === "coming" ? asc(bookings.starts_at) : desc(bookings.starts_at), bookings.id)
    // One extra row tells whether there are more.
    .limit(perPage + 1);
  return {
    items: rows.slice(0, perPage).map((row) => ({
      ...row,
      arrived: row.checked_in_at && localTime(row.checked_in_at).time,
      when: whenOf(row),
      canCancel: row.status === "confirmed" && !row.checked_in_at && row.ends_at > new Date(),
    })),
    more: rows.length > perPage,
  };
}
export async function addOwnBooking(actor: Actor, input: z.infer<typeof ownBookingInput>) {
  return getDb().transaction(async (tx) => {
    const owner = await activeOwner(tx, actor);
    await takeTurn(tx, input.offer_id);
    const found = await ownOffer(tx, owner.id, input.offer_id);
    const { id, code } = await addBooking(tx, found, input, "business", null);
    return { id, code };
  });
}
export const cancelInput = z.strictObject({ reason: line(500).min(1, "Tell them why.") });
export async function cancelForGuest(
  actor: Actor,
  id: string,
  { reason }: z.infer<typeof cancelInput>,
) {
  const db = getDb();
  const owner = await anyOwner(db, actor);
  const own = and(
    eq(bookings.id, id),
    exists(
      db
        .select({ id: places.id })
        .from(bookingOffers)
        .innerJoin(places, eq(places.id, bookingOffers.place_id))
        .where(and(eq(bookingOffers.id, bookings.offer_id), eq(places.owner_id, owner.id))),
    ),
  );
  const [cancelled] = await db
    .update(bookings)
    .set({ status: "cancelled", cancelled_by: "business", cancel_reason: reason })
    .where(
      and(
        own,
        eq(bookings.status, "confirmed"),
        isNull(bookings.checked_in_at),
        gt(bookings.ends_at, sql`now()`),
      ),
    )
    .returning();
  if (!cancelled) {
    if (!(await db.$count(bookings, own))) throw notFound("Booking");
    throw new AppError(409, "too_late", "This booking is over, used or already cancelled.");
  }
  if (!cancelled.user_id) return;
  const [guest] = await db
    .select({ email: users.email, place: places.name, slug: places.slug })
    .from(users)
    .innerJoin(bookingOffers, eq(bookingOffers.id, cancelled.offer_id))
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .where(eq(users.id, cancelled.user_id));
  postEmail(guest.email, {
    subject: `Your booking at ${guest.place} was cancelled`,
    preview: bookingSummary(cancelled),
    title: "Your booking was cancelled.",
    text: `${guest.place} cancelled your booking: ${bookingSummary(cancelled)}. Their reason: ${reason}`,
    action: "See my bookings",
    link: `${env().BETTER_AUTH_URL}/account#bookings`,
    ignore: "You received this email because you booked on LetsGoo.",
  });
}
