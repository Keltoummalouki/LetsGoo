import "server-only";
import { and, asc, desc, eq, exists, gte, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { addDays, dayText, localTime, moneyText } from "@/lib/booking";
import { passState, planText, ticketPath } from "@/lib/ticket";
import type { Actor } from "../auth";
import { getDb, type Queries } from "../db/client";
import { owners, passes, passPlans, placeCards as cards, places, users } from "../db/schema";
import { postEmail } from "../email";
import { env } from "../env";
import { AppError, notFound } from "../errors";
import { guestName, newCode } from "./bookings";
import { activeOwner, anyOwner } from "./business";
import { spendDailyLimit } from "./members";
import { ownPlace } from "./offers";
import { line, phone } from "./place-input";

// Cards and bracelets. A guest takes one online, pays at the venue, and it starts that day.

const today = () => localTime(new Date()).date;
const site = () => env().BETTER_AUTH_URL;

const planFields = {
  name: line(120).min(1, "Enter a name."),
  description: line(1000).optional(),
  price: z
    .number()
    .min(0)
    .max(1_000_000)
    .transform((price) => Math.round(price * 100) / 100),
  entries: z.number().int().min(1).max(1000).nullable(),
  days: z.number().int().min(1).max(366),
  active: z.boolean().optional(),
};
export const planInput = z.strictObject({ place_id: z.uuid(), ...planFields });
export const planChange = z
  .strictObject(planFields)
  .partial()
  .refine((values) => Object.keys(values).length > 0, "Send something to change.");

const planOf = (db: Queries, ownerId: string) =>
  exists(
    db
      .select({ id: places.id })
      .from(places)
      .where(and(eq(places.id, passPlans.place_id), eq(places.owner_id, ownerId))),
  );
export async function ownPlans(actor: Actor) {
  const db = getDb();
  const owner = await anyOwner(db, actor);
  const rows = await db
    .select({ plan: passPlans, sold: db.$count(passes, eq(passes.plan_id, passPlans.id)) })
    .from(passPlans)
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .where(eq(places.owner_id, owner.id))
    .orderBy(asc(passPlans.created_at), passPlans.id);
  return rows.map(({ plan, sold }) => ({ ...plan, sold }));
}
export async function addPlan(actor: Actor, input: z.infer<typeof planInput>) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  await ownPlace(db, owner.id, input.place_id);
  const [plan] = await db.insert(passPlans).values(input).returning();
  return plan;
}
// Passes already taken keep their price, entries and duration.
export async function changePlan(actor: Actor, id: string, input: z.infer<typeof planChange>) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  const [plan] = await db
    .update(passPlans)
    .set(input)
    .where(and(eq(passPlans.id, id), planOf(db, owner.id)))
    .returning();
  if (!plan) throw notFound("Pass");
  return plan;
}
export async function removePlan(actor: Actor, id: string) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  const own = and(eq(passPlans.id, id), planOf(db, owner.id));
  if (!(await db.$count(passPlans, own))) throw notFound("Pass");
  if (await db.$count(passes, eq(passes.plan_id, id)))
    throw new AppError(
      409,
      "in_use",
      "People have taken this pass, so it can’t be deleted. Pause it instead.",
    );
  await db.delete(passPlans).where(own);
}

type Plan = typeof passPlans.$inferSelect;
const passOf = (plan: Plan, guest: { name: string; phone: string }) => ({
  // One letter more than a booking, so a code says which of the two it is.
  code: `P${newCode()}`,
  plan_id: plan.id,
  plan_name: plan.name,
  price: plan.price,
  entries: plan.entries,
  days: plan.days,
  ...guest,
});
export const passInput = z.strictObject({ plan_id: z.uuid(), name: guestName, phone });
export async function takePass(actor: Actor, { plan_id, ...guest }: z.infer<typeof passInput>) {
  const { pass, place, email } = await getDb().transaction(async (tx) => {
    // Only what visitors can see, at a place whose business can activate it.
    const [found] = await tx
      .select({ plan: passPlans, place: { name: places.name }, email: owners.email })
      .from(passPlans)
      .innerJoin(cards, eq(cards.id, passPlans.place_id))
      .innerJoin(places, eq(places.id, passPlans.place_id))
      .innerJoin(owners, eq(owners.id, places.owner_id))
      .where(and(eq(passPlans.id, plan_id), eq(passPlans.active, true), isNotNull(owners.user_id)));
    if (!found) throw notFound("Pass");
    if (!actor.admin) await spendDailyLimit(tx, actor, "pass");
    const [pass] = await tx
      .insert(passes)
      .values({ ...passOf(found.plan, guest), user_id: actor.id })
      .onConflictDoNothing()
      .returning();
    if (!pass)
      throw new AppError(
        409,
        "already_exists",
        "You already have this pass. Pay at the venue to start it.",
      );
    return { pass, place: found.place, email: found.email };
  });
  const what = `${pass.plan_name} (${planText(pass)})`;
  postEmail(actor.email, {
    subject: `Your pass for ${place.name}`,
    preview: "Show it at the venue and pay there to start it.",
    title: "Your pass is ready to start.",
    text: `${place.name}: ${what}. Show it when you arrive${pass.price ? ` and pay ${moneyText(pass.price)}` : ""}. The venue then activates it, and its days count from there. Your code is ${pass.code}.`,
    action: "Open my pass",
    link: site() + ticketPath(pass.code),
    ignore: "You received this email because you took a pass on LetsGoo.",
  });
  if (email)
    postEmail(email, {
      subject: `Someone wants a pass at ${place.name}`,
      preview: what,
      title: "Someone took a pass.",
      text: `${pass.name} (${pass.phone}) wants ${what}. Scan it when they arrive, take ${moneyText(pass.price)}, then activate it.`,
      action: "See my passes",
      link: `${site()}/business?section=passes`,
      ignore: "You received this email because you manage a place on LetsGoo.",
    });
  return { id: pass.id, code: pass.code };
}
// Sold at the desk, so it is paid and starts at once.
export const soldPassInput = z.strictObject({
  plan_id: z.uuid(),
  name: guestName,
  phone: z.union([z.literal(""), phone]).default(""),
});
export async function sellPass(actor: Actor, { plan_id, ...guest }: z.infer<typeof soldPassInput>) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  const [plan] = await db
    .select()
    .from(passPlans)
    .where(and(eq(passPlans.id, plan_id), planOf(db, owner.id)));
  if (!plan) throw notFound("Pass");
  const [pass] = await db
    .insert(passes)
    .values({
      ...passOf(plan, guest),
      status: "active",
      valid_until: addDays(today(), plan.days - 1),
    })
    .returning();
  return { id: pass.id, code: pass.code };
}

export const usedEntries = sql<number>`(
  select coalesce(sum(e.people), 0)::int from pass_entries e where e.pass_id = ${passes.id}
)`;
export const passColumns = {
  id: passes.id,
  code: passes.code,
  title: passes.plan_name,
  price: passes.price,
  entries: passes.entries,
  days: passes.days,
  status: passes.status,
  valid_until: passes.valid_until,
  cancelled_by: passes.cancelled_by,
  cancel_reason: passes.cancel_reason,
  used: usedEntries,
  // The page may be hidden since. The pass still says where to go.
  place: { name: places.name, slug: cards.slug, address: places.address, phone: places.phone },
};
type PassColumns = {
  status: "waiting" | "active" | "cancelled";
  valid_until: string | null;
  entries: number | null;
  used: number;
};
export function asTicket<T extends PassColumns>({ status, used, ...pass }: T) {
  const left = pass.entries === null ? null : Math.max(0, pass.entries - used);
  return {
    ...pass,
    kind: "pass" as const,
    when: null,
    people: null,
    left,
    state: passState({ status, valid_until: pass.valid_until }, left, today()),
  };
}
export async function ownPasses(actor: Actor) {
  const rows = await getDb()
    .select(passColumns)
    .from(passes)
    .innerJoin(passPlans, eq(passPlans.id, passes.plan_id))
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .leftJoin(cards, eq(cards.id, places.id))
    .where(eq(passes.user_id, actor.id))
    .orderBy(desc(passes.created_at), passes.id)
    .limit(50);
  return rows.map(asTicket);
}
export async function cancelOwnPass(actor: Actor, id: string) {
  const db = getDb();
  const own = and(eq(passes.id, id), eq(passes.user_id, actor.id));
  const [cancelled] = await db
    .update(passes)
    .set({ status: "cancelled", cancelled_by: "guest" })
    .where(and(own, eq(passes.status, "waiting")))
    .returning({ id: passes.id });
  if (cancelled) return;
  if (!(await db.$count(passes, own))) throw notFound("Pass");
  throw new AppError(
    409,
    "too_late",
    "This pass has started or is already cancelled. Ask the venue.",
  );
}

const perPage = 100;
export const passesQuery = z.object({
  view: z.enum(["waiting", "active", "ended"]).default("active"),
});
export async function placePasses(actor: Actor, { view }: z.infer<typeof passesQuery>) {
  const db = getDb();
  const owner = await anyOwner(db, actor);
  const usedUp = sql`${passes.entries} <= ${usedEntries}`;
  const rows = await db
    .select({ ...passColumns, name: passes.name, phone: passes.phone })
    .from(passes)
    .innerJoin(passPlans, eq(passPlans.id, passes.plan_id))
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .leftJoin(cards, eq(cards.id, places.id))
    .where(
      and(
        eq(places.owner_id, owner.id),
        view === "waiting"
          ? eq(passes.status, "waiting")
          : view === "active"
            ? and(
                eq(passes.status, "active"),
                gte(passes.valid_until, today()),
                or(isNull(passes.entries), sql`not (${usedUp})`),
              )
            : or(
                eq(passes.status, "cancelled"),
                and(eq(passes.status, "active"), or(lt(passes.valid_until, today()), usedUp)),
              ),
      ),
    )
    .orderBy(desc(passes.created_at), passes.id)
    .limit(perPage + 1);
  return { items: rows.slice(0, perPage).map(asTicket), more: rows.length > perPage };
}
const heldAt = (db: Queries, ownerId: string) =>
  exists(
    db
      .select({ id: places.id })
      .from(passPlans)
      .innerJoin(places, eq(places.id, passPlans.place_id))
      .where(and(eq(passPlans.id, passes.plan_id), eq(places.owner_id, ownerId))),
  );
async function tellHolder(
  pass: typeof passes.$inferSelect,
  message: (place: string) => { subject: string; preview: string; title: string; text: string },
) {
  if (!pass.user_id) return;
  const [holder] = await getDb()
    .select({ email: users.email, place: places.name })
    .from(users)
    .innerJoin(passPlans, eq(passPlans.id, pass.plan_id))
    .innerJoin(places, eq(places.id, passPlans.place_id))
    .where(eq(users.id, pass.user_id));
  postEmail(holder.email, {
    ...message(holder.place),
    action: "Open my pass",
    link: site() + ticketPath(pass.code),
    ignore: "You received this email because you took a pass on LetsGoo.",
  });
}
// The business was paid. Pressing twice changes nothing.
export async function activatePass(actor: Actor, id: string) {
  const db = getDb();
  const owner = await activeOwner(db, actor);
  const own = and(eq(passes.id, id), heldAt(db, owner.id));
  const [pass] = await db
    .update(passes)
    .set({ status: "active", valid_until: sql`${today()}::date + ${passes.days} - 1` })
    .where(and(own, eq(passes.status, "waiting")))
    .returning();
  if (!pass) {
    if (!(await db.$count(passes, own))) throw notFound("Pass");
    throw new AppError(409, "already_answered", "This pass is already active or cancelled.");
  }
  await tellHolder(pass, (place) => ({
    subject: `Your pass for ${place} is active`,
    preview: `It works until ${dayText(pass.valid_until!)}.`,
    title: "Your pass is active.",
    text: `${pass.plan_name} at ${place} works until ${dayText(pass.valid_until!)}. Show it each time you come. Your code is ${pass.code}.`,
  }));
}
export async function cancelPassFor(actor: Actor, id: string, { reason }: { reason: string }) {
  const db = getDb();
  const owner = await anyOwner(db, actor);
  const own = and(eq(passes.id, id), heldAt(db, owner.id));
  const [pass] = await db
    .update(passes)
    .set({ status: "cancelled", cancelled_by: "business", cancel_reason: reason })
    .where(and(own, sql`${passes.status} <> 'cancelled'`))
    .returning();
  if (!pass) {
    if (!(await db.$count(passes, own))) throw notFound("Pass");
    throw new AppError(409, "already_cancelled", "This pass is already cancelled.");
  }
  await tellHolder(pass, (place) => ({
    subject: `Your pass for ${place} was cancelled`,
    preview: pass.plan_name,
    title: "Your pass was cancelled.",
    text: `${place} cancelled your pass: ${pass.plan_name}. Their reason: ${reason}`,
  }));
}
