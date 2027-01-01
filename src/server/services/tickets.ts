import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { dayText, localTime, whenOf } from "@/lib/booking";
import { bookingState, readCode, type ScannedTicket, type TicketState } from "@/lib/ticket";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import {
  bookingOffers,
  bookings,
  passEntries,
  passes,
  passPlans,
  placeCards as cards,
  places,
} from "../db/schema";
import { AppError, notFound } from "../errors";
import { anyOwner } from "./business";
import { asTicket, passColumns } from "./passes";

// Tickets at the entrance. Whoever has the code can show it. Only the business can use it.

export const ticketCode = z.string().transform((text, ctx) => {
  const code = readCode(text);
  if (!code) ctx.addIssue({ code: "custom", message: "This isn’t a LetsGoo ticket." });
  return code;
});
const isPass = (code: string) => code.length === 9;

const bookingColumns = {
  id: bookings.id,
  code: bookings.code,
  title: bookings.offer_name,
  price: bookings.price,
  people: bookings.people,
  status: bookings.status,
  starts_at: bookings.starts_at,
  ends_at: bookings.ends_at,
  checked_in_at: bookings.checked_in_at,
  place: { name: places.name, slug: cards.slug, address: places.address, phone: places.phone },
};
type BookingColumns = Pick<
  typeof bookings.$inferSelect,
  "status" | "starts_at" | "ends_at" | "checked_in_at"
>;
function bookingTicket<T extends BookingColumns>({
  status,
  starts_at,
  ends_at,
  checked_in_at,
  ...booking
}: T) {
  const now = new Date();
  const when = whenOf({ starts_at, ends_at });
  return {
    ...booking,
    kind: "booking" as const,
    when,
    entries: null,
    left: null,
    days: null,
    valid_until: null,
    state: bookingState(
      { status, starts_at, ends_at, checked_in_at },
      when.date,
      localTime(now).date,
      now,
    ),
  };
}
async function findBooking(db: Queries, code: string, ownerId?: string) {
  const [found] = await db
    .select({ ...bookingColumns, name: bookings.name, phone: bookings.phone, note: bookings.note })
    .from(bookings)
    .innerJoin(bookingOffers, eq(bookingOffers.id, bookings.offer_id))
    .innerJoin(places, eq(places.id, bookingOffers.place_id))
    .leftJoin(cards, eq(cards.id, places.id))
    .where(and(eq(bookings.code, code), ownerId ? eq(places.owner_id, ownerId) : undefined));
  return found;
}
async function findPass(db: Queries, code: string, ownerId?: string) {
  const [found] = await db
    .select({ ...passColumns, name: passes.name, phone: passes.phone })
    .from(passes)
    .innerJoin(passPlans, eq(passPlans.id, passes.plan_id))
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .leftJoin(cards, eq(cards.id, places.id))
    .where(and(eq(passes.code, code), ownerId ? eq(places.owner_id, ownerId) : undefined));
  return found;
}
// Opened by anyone with the link, so it never says whose it is.
export async function ticket(code: string) {
  const db = getDb();
  const found = isPass(code) ? await findPass(db, code) : await findBooking(db, code);
  if (!found) throw notFound("Ticket");
  const { id: _id, name: _name, phone: _phone, ...rest } = found;
  void [_id, _name, _phone];
  if ("cancel_reason" in rest) {
    const { cancel_reason: _reason, cancelled_by: _by, ...pass } = rest;
    void [_reason, _by];
    return asTicket(pass);
  }
  const { note: _note, ...booking } = rest;
  void _note;
  return bookingTicket(booking);
}

// How long a mistake at the entrance can be taken back.
const undoTime = 60 * 60_000;
const recent = (at: Date | undefined | null) => !!at && Date.now() - at.getTime() < undoTime;
async function scanned(db: Queries, ownerId: string, code: string): Promise<ScannedTicket> {
  const elsewhere = () =>
    new AppError(404, "not_found", "This ticket isn’t for one of your places. Check the code.");
  if (!isPass(code)) {
    const found = await findBooking(db, code, ownerId);
    if (!found) throw elsewhere();
    const at = found.checked_in_at;
    return {
      ...bookingTicket(found),
      entered: at ? [{ people: found.people, ...localTime(at) }] : [],
      canUndo: found.status === "confirmed" && recent(at),
    };
  }
  const found = await findPass(db, code, ownerId);
  if (!found) throw elsewhere();
  const latest = await db
    .select()
    .from(passEntries)
    .where(eq(passEntries.pass_id, found.id))
    .orderBy(desc(passEntries.created_at))
    .limit(5);
  return {
    ...asTicket(found),
    note: "",
    entered: latest.map((entry) => ({ people: entry.people, ...localTime(entry.created_at) })),
    canUndo: found.status === "active" && recent(latest[0]?.created_at),
  };
}
// Guests have already booked or paid, so a suspended owner can still let them in.
export async function scan(actor: Actor, code: string) {
  const db = getDb();
  return scanned(db, (await anyOwner(db, actor)).id, code);
}
function refusal({ state, when, valid_until, entered }: ScannedTicket) {
  const messages: Record<Exclude<TicketState, "ready">, string> = {
    waiting: "This pass isn’t paid yet. Activate it first.",
    early: `This ticket is for ${when && dayText(when.date)}.`,
    used: when
      ? `This ticket was already used, at ${entered[0]?.time}.`
      : "Every entry of this pass has been used.",
    over: `This ticket ended on ${dayText(when?.date ?? valid_until ?? "")}.`,
    cancelled: "This ticket was cancelled.",
  };
  return new AppError(409, state, messages[state as Exclude<TicketState, "ready">]);
}
// Two phones scanning the same ticket take turns, so it lets people in once.
async function takeTurn(db: Queries, code: string) {
  if (isPass(code))
    await db.select({ id: passes.id }).from(passes).where(eq(passes.code, code)).for("update");
  else
    await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(eq(bookings.code, code))
      .for("update");
}
// A booking comes in together. A pass can bring several people, one entry each.
export const enterInput = z.strictObject({ people: z.number().int().min(1).max(1000).default(1) });
export async function enter(actor: Actor, code: string, { people }: z.infer<typeof enterInput>) {
  return getDb().transaction(async (tx) => {
    const { id: ownerId } = await anyOwner(tx, actor);
    await takeTurn(tx, code);
    const found = await scanned(tx, ownerId, code);
    if (found.state !== "ready") throw refusal(found);
    if (found.kind === "booking")
      await tx
        .update(bookings)
        .set({ checked_in_at: new Date() })
        .where(and(eq(bookings.id, found.id), isNull(bookings.checked_in_at)));
    else {
      if (found.left !== null && people > found.left)
        throw new AppError(409, "used", `Only ${found.left} left on this pass.`);
      await tx.insert(passEntries).values({ pass_id: found.id, people });
    }
    return scanned(tx, ownerId, code);
  });
}
export async function undoEntry(actor: Actor, code: string) {
  return getDb().transaction(async (tx) => {
    const { id: ownerId } = await anyOwner(tx, actor);
    await takeTurn(tx, code);
    const found = await scanned(tx, ownerId, code);
    if (!found.canUndo) throw new AppError(409, "too_late", "There is no recent entry to undo.");
    if (found.kind === "booking")
      await tx.update(bookings).set({ checked_in_at: null }).where(eq(bookings.id, found.id));
    else {
      const [last] = await tx
        .select({ id: passEntries.id })
        .from(passEntries)
        .where(eq(passEntries.pass_id, found.id))
        .orderBy(desc(passEntries.created_at))
        .limit(1);
      await tx.delete(passEntries).where(eq(passEntries.id, last.id));
    }
    return scanned(tx, ownerId, code);
  });
}
