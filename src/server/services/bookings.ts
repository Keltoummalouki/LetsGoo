import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gt, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  addDays,
  bookingDays,
  localTime,
  moneyText,
  mostPeople,
  mostTaken,
  peopleText,
  startsOn,
  totalFor,
  unitsFor,
  whenOf,
  whenText,
} from "@/lib/booking";
import { ticketPath } from "@/lib/ticket";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import {
  bookingOffers,
  bookings,
  owners,
  placeCards as cards,
  placeClosures,
  places,
} from "../db/schema";
import { postEmail } from "../email";
import { env } from "../env";
import { AppError, notFound } from "../errors";
import { spendDailyLimit } from "./members";
import { line, phone } from "./place-input";

// Booking a time. Nobody has to accept it: it is confirmed while there is room.

type Offer = typeof bookingOffers.$inferSelect;
export type Bookable = {
  offer: Offer;
  place: { id: string; name: string; slug: string; visit: typeof places.$inferSelect.visit };
  owner: { email: string } | null;
};
const bookableColumns = {
  offer: bookingOffers,
  place: { id: places.id, name: places.name, slug: places.slug, visit: places.visit },
  owner: { email: owners.email },
};
// Only what visitors can see, at a place whose business reads its bookings.
export async function openOffer(db: Queries, id: string): Promise<Bookable> {
  const [found] = await db
    .select(bookableColumns)
    .from(bookingOffers)
    .innerJoin(cards, eq(cards.id, bookingOffers.place_id))
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .innerJoin(owners, eq(owners.id, places.owner_id))
    .where(
      and(eq(bookingOffers.id, id), eq(bookingOffers.active, true), isNotNull(owners.user_id)),
    );
  if (!found) throw notFound("Offer");
  return found;
}
// An owner reaches their own, even paused or on a page that is not online.
export async function ownOffer(db: Queries, ownerId: string, id: string): Promise<Bookable> {
  const [found] = await db
    .select(bookableColumns)
    .from(bookingOffers)
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .innerJoin(owners, eq(owners.id, places.owner_id))
    .where(and(eq(bookingOffers.id, id), eq(places.owner_id, ownerId)));
  if (!found) throw notFound("Offer");
  return found;
}
// Bookings of one offer, and changes to it, take turns.
export async function takeTurn(db: Queries, offerId: string) {
  await db
    .select({ id: bookingOffers.id })
    .from(bookingOffers)
    .where(eq(bookingOffers.id, offerId))
    .for("update");
}

// Guests give the notice the owner asks for. Owners can also add someone who just walked in.
export type Side = "guest" | "business";
const earliest = (side: Side, offer: Offer, minutes: number) =>
  new Date(Date.now() + (side === "guest" ? offer.notice_minutes : -minutes) * 60_000);

async function planOf(db: Queries, { offer, place }: Bookable, minutes: number) {
  const rate = offer.rates.find((r) => r.minutes === minutes);
  if (!rate) throw new AppError(400, "invalid", "Choose one of the durations.");
  const closed = await db
    .select({ day: placeClosures.day })
    .from(placeClosures)
    .where(eq(placeClosures.place_id, place.id));
  return {
    rate,
    schedule: offer.schedule ?? place.visit?.schedule ?? {},
    closed: new Set(closed.map((c) => c.day)),
    step: offer.step_minutes,
    minutes,
  };
}
function checkPeople(offer: Offer, people: number) {
  const most = mostPeople(offer);
  if (people > most) throw new AppError(400, "invalid", `Up to ${peopleText(most)} per booking.`);
  return unitsFor(offer, people);
}
const takenFrom = (db: Queries, offerId: string, from: Date) =>
  db
    .select({ starts_at: bookings.starts_at, ends_at: bookings.ends_at, units: bookings.units })
    .from(bookings)
    .where(
      and(
        eq(bookings.offer_id, offerId),
        eq(bookings.status, "confirmed"),
        gt(bookings.ends_at, from),
      ),
    );

export const timesQuery = z.object({
  minutes: z.coerce.number().int(),
  people: z.coerce.number().int().min(1).max(100_000).default(1),
  date: z.iso.date().optional(),
});
// The days with room for these people, and the times of one of them.
export async function times(
  found: Bookable,
  { minutes, people, date }: z.infer<typeof timesQuery>,
  side: Side,
) {
  const db = getDb();
  const { offer } = found;
  const units = checkPeople(offer, people);
  const plan = await planOf(db, found, minutes);
  const from = earliest(side, offer, minutes);
  const taken = await takenFrom(db, offer.id, from);
  const on = (day: string) =>
    startsOn(day, plan)
      .filter((start) => start >= from)
      .map((start) => {
        const end = new Date(start.getTime() + minutes * 60_000);
        const left = Math.max(0, offer.capacity - mostTaken(taken, start, end));
        return { start, time: localTime(start).time, left, free: left >= units };
      });
  const first = localTime(from).date;
  const last = addDays(localTime(new Date()).date, bookingDays);
  const open: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1))
    if (on(day).some((time) => time.free)) open.push(day);
  // A day that just filled up still shows its times, so people see what happened.
  const shown = date && date >= first && date <= last ? date : (open[0] ?? null);
  return { days: open, date: shown, times: shown ? on(shown) : [] };
}

const people = z.number().int().min(1).max(100_000);
export const guestName = line(80).min(1, "Enter a name.");
const chosen = { offer_id: z.uuid(), minutes: z.number().int(), start: z.coerce.date(), people };
export const bookingInput = z.strictObject({
  ...chosen,
  name: guestName,
  phone,
  note: line(500).default(""),
});
// People who call or walk in do not always leave a number.
export const ownBookingInput = z.strictObject({
  ...chosen,
  name: guestName,
  phone: z.union([z.literal(""), phone]).default(""),
  note: line(500).default(""),
});

// No 0, 1, I, L, O or U: people read these out at the entrance. The code alone opens the
// ticket, so it has to stay impossible to guess.
const letters = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const newCode = () =>
  Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join("");

// Runs in a transaction that has taken its turn, so what is free stays free until it ends.
export async function addBooking(
  db: Queries,
  found: Bookable,
  input: z.infer<typeof bookingInput>,
  side: Side,
  userId: string | null,
) {
  const { offer } = found;
  const units = checkPeople(offer, input.people);
  const plan = await planOf(db, found, input.minutes);
  const start = input.start;
  const day = localTime(start).date;
  const offered =
    start >= earliest(side, offer, input.minutes) &&
    day <= addDays(localTime(new Date()).date, bookingDays) &&
    startsOn(day, plan).some((time) => time.getTime() === start.getTime());
  if (!offered)
    throw new AppError(
      409,
      "not_available",
      "This time can’t be booked anymore. Choose another one.",
    );
  const end = new Date(start.getTime() + input.minutes * 60_000);
  const left = offer.capacity - mostTaken(await takenFrom(db, offer.id, start), start, end);
  if (units > left)
    throw new AppError(409, "full", "This time just filled up. Choose another one.");
  const [booking] = await db
    .insert(bookings)
    .values({
      code: newCode(),
      offer_id: offer.id,
      user_id: userId,
      starts_at: start,
      ends_at: end,
      people: input.people,
      units,
      offer_name: offer.name,
      price: totalFor(offer, plan.rate, input.people),
      name: input.name,
      phone: input.phone,
      note: input.note,
    })
    .onConflictDoNothing()
    .returning();
  if (!booking)
    throw new AppError(
      409,
      "already_exists",
      "You’ve already booked this time. To change it, cancel that booking first.",
    );
  return booking;
}

type Booking = typeof bookings.$inferSelect;
export const bookingSummary = (b: Booking) =>
  `${b.offer_name}, ${whenText(whenOf(b))}, for ${peopleText(b.people)}`;
export async function book(actor: Actor, input: z.infer<typeof bookingInput>) {
  const { booking, found } = await getDb().transaction(async (tx) => {
    await takeTurn(tx, input.offer_id);
    const found = await openOffer(tx, input.offer_id);
    if (!actor.admin) await spendDailyLimit(tx, actor, "booking");
    return { booking: await addBooking(tx, found, input, "guest", actor.id), found };
  });
  const { place, owner } = found;
  const site = env().BETTER_AUTH_URL;
  postEmail(actor.email, {
    subject: `Booked: ${place.name}`,
    preview: `${whenText(whenOf(booking))}. Your code is ${booking.code}.`,
    title: "You’re booked.",
    text: `${place.name}: ${bookingSummary(booking)}. ${booking.price ? `You pay ${moneyText(booking.price)} at the venue.` : "It’s free."} Your booking code is ${booking.code}: show your ticket when you arrive. If your plans change, cancel so someone else can come.`,
    action: "Open my ticket",
    link: site + ticketPath(booking.code),
    ignore: "You received this email because you booked on LetsGoo.",
  });
  if (owner?.email)
    postEmail(owner.email, {
      subject: `New booking at ${place.name}`,
      preview: bookingSummary(booking),
      title: "You have a new booking.",
      text: `${booking.name} (${booking.phone}) booked ${bookingSummary(booking)}. ${booking.price ? `They pay ${moneyText(booking.price)} at your place.` : "It’s free."} Their code is ${booking.code}.${booking.note ? ` Their note: ${booking.note}` : ""}`,
      action: "See my bookings",
      link: `${site}/business?section=bookings`,
      ignore: "You received this email because you manage a place on LetsGoo.",
    });
  return { id: booking.id, code: booking.code };
}

// Someone's bookings: the next ones first, then the latest ones.
export async function ownBookings(actor: Actor) {
  const db = getDb();
  const list = (coming: boolean) =>
    db
      .select({
        id: bookings.id,
        code: bookings.code,
        offer_name: bookings.offer_name,
        starts_at: bookings.starts_at,
        ends_at: bookings.ends_at,
        people: bookings.people,
        price: bookings.price,
        status: bookings.status,
        cancelled_by: bookings.cancelled_by,
        cancel_reason: bookings.cancel_reason,
        checked_in_at: bookings.checked_in_at,
        // The page may be hidden since. The booking still says where to go.
        place: {
          name: places.name,
          slug: cards.slug,
          address: places.address,
          phone: places.phone,
        },
      })
      .from(bookings)
      .innerJoin(bookingOffers, eq(bookingOffers.id, bookings.offer_id))
      .innerJoin(places, eq(places.id, bookingOffers.place_id))
      .leftJoin(cards, eq(cards.id, places.id))
      .where(
        and(
          eq(bookings.user_id, actor.id),
          coming ? gte(bookings.ends_at, sql`now()`) : sql`${bookings.ends_at} < now()`,
        ),
      )
      .orderBy(coming ? asc(bookings.starts_at) : desc(bookings.starts_at), bookings.id)
      .limit(coming ? 50 : 10)
      .then((rows) =>
        rows.map((row) => ({
          ...row,
          when: whenOf(row),
          arrived: row.checked_in_at && localTime(row.checked_in_at).time,
          canCancel: row.status === "confirmed" && !row.checked_in_at && row.starts_at > new Date(),
        })),
      );
  const [coming, past] = await Promise.all([list(true), list(false)]);
  return { coming, past };
}
export async function cancelOwnBooking(actor: Actor, id: string) {
  const db = getDb();
  const [cancelled] = await db
    .update(bookings)
    .set({ status: "cancelled", cancelled_by: "guest" })
    .where(
      and(
        eq(bookings.id, id),
        eq(bookings.user_id, actor.id),
        eq(bookings.status, "confirmed"),
        isNull(bookings.checked_in_at),
        gt(bookings.starts_at, sql`now()`),
      ),
    )
    .returning();
  if (!cancelled) {
    const [own] = await db
      .select({ status: bookings.status })
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.user_id, actor.id)));
    if (!own) throw notFound("Booking");
    throw own.status === "cancelled"
      ? new AppError(409, "already_cancelled", "This booking is already cancelled.")
      : new AppError(409, "too_late", "This booking has started. Call the venue instead.");
  }
  const [venue] = await db
    .select({ name: places.name, email: owners.email })
    .from(bookingOffers)
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .leftJoin(owners, and(eq(owners.id, places.owner_id), isNotNull(owners.user_id)))
    .where(eq(bookingOffers.id, cancelled.offer_id));
  if (venue.email)
    postEmail(venue.email, {
      subject: `Booking cancelled at ${venue.name}`,
      preview: bookingSummary(cancelled),
      title: "A guest cancelled.",
      text: `${cancelled.name} cancelled ${bookingSummary(cancelled)}. This time can be booked again.`,
      action: "See my bookings",
      link: `${env().BETTER_AUTH_URL}/business?section=bookings`,
      ignore: "You received this email because you manage a place on LetsGoo.",
    });
}
