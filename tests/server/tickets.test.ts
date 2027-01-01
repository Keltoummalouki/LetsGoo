import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import * as adminMember from "@/app/api/admin/members/[id]/route";
import * as cancelBooking from "@/app/api/bookings/[id]/cancel/route";
import * as bookingsRoute from "@/app/api/business/bookings/route";
import * as ownerCancelBooking from "@/app/api/business/bookings/[id]/cancel/route";
import * as planRoute from "@/app/api/business/pass-plans/[id]/route";
import * as plansRoute from "@/app/api/business/pass-plans/route";
import * as activateRoute from "@/app/api/business/passes/[id]/activate/route";
import * as ownerCancelPass from "@/app/api/business/passes/[id]/cancel/route";
import * as passesRoute from "@/app/api/business/passes/route";
import * as enterRoute from "@/app/api/business/tickets/[code]/enter/route";
import * as scanRoute from "@/app/api/business/tickets/[code]/route";
import * as myPasses from "@/app/api/me/passes/route";
import * as cancelPass from "@/app/api/passes/[id]/cancel/route";
import * as takeRoute from "@/app/api/passes/route";
import * as publicPlace from "@/app/api/places/[slug]/route";
import * as ticketRoute from "@/app/api/tickets/[code]/route";
import { addDays, localTime } from "@/lib/booking";
import { getDb } from "@/server/db/client";
import { bookingOffers, bookings, owners, passEntries, passes, places } from "@/server/db/schema";
import * as email from "@/server/email";
import { newCode } from "@/server/services/bookings";
import { auth, call, member, newVenue, password, type Member } from "./helpers";

let admin: Member;
beforeAll(async () => {
  admin = await member({ admin: true });
});
const today = localTime(new Date()).date;
const hour = 3_600_000;
type Row<P> = { as?: Member; params?: P; body?: unknown };
const post = <P>(handler: Parameters<typeof call<P>>[0], options: Row<P>) =>
  call(handler, "/x", { method: "POST", ...options });
const show = (code: string) => call(ticketRoute.GET, "/x", { params: { code } });
const scan = (as: Member | undefined, code: string) => call(scanRoute.GET, "/x", { as, params: { code } });
const enter = (as: Member | undefined, code: string, body: object = {}) =>
  post(enterRoute.POST, { as, params: { code }, body });
const undo = (as: Member | undefined, code: string) =>
  call(enterRoute.DELETE, "/x", { method: "DELETE", as, params: { code } });

// A booking that starts in some hours.
async function booked(hours = 0, fields: Partial<typeof bookings.$inferInsert> = {}) {
  const made = await newVenue();
  const [offer] = await getDb()
    .insert(bookingOffers)
    .values({ place_id: made.place.id, name: "Bowling", price_per: "person", capacity: 9, max_people: 9, rates: [{ minutes: 60, price: 80 }] })
    .returning();
  const guest = await member();
  const starts_at = new Date(Date.now() + hours * hour);
  const [booking] = await getDb()
    .insert(bookings)
    .values({
      code: newCode(), offer_id: offer.id, user_id: guest.id, starts_at, ends_at: new Date(starts_at.getTime() + hour),
      people: 3, units: 3, offer_name: "Bowling", price: 240, name: "Sara", phone: "0612345678", note: "A birthday", ...fields,
    })
    .returning();
  return { ...made, guest, booking };
}
const card = { name: "Ten entries", price: 500, entries: 10, days: 90 };
const addPlan = (as: Member | undefined, body: object) => post(plansRoute.POST, { as, body: { ...card, ...body } });
async function withPlan(plan: object = {}) {
  const made = await newVenue();
  const { status, data } = await addPlan(made.person, { place_id: made.place.id, ...plan });
  expect(status, JSON.stringify(data)).toBe(200);
  return { ...made, plan: data as { id: string } };
}
const guestDetails = { name: "Sara", phone: "0612 34 56 78" };
const take = (as: Member | undefined, plan_id: string, body: object = {}) =>
  post(takeRoute.POST, { as, body: { plan_id, ...guestDetails, ...body } });
const sell = async (as: Member, plan_id: string) =>
  (await post(passesRoute.POST, { as, body: { plan_id, name: "Walk-in" } })).data as { id: string; code: string };
const activate = (as: Member, id: string) => post(activateRoute.POST, { as, params: { id } });
const cancelFor = (as: Member, id: string, reason = "Refunded.") =>
  post(ownerCancelPass.POST, { as, params: { id }, body: { reason } });
const mine = async (as: Member) => (await call(myPasses.GET, "/x", { as })).data;
const list = async (as: Member, view: string) =>
  (await call(passesRoute.GET, `/x?view=${view}`, { as })).data.items.map((p: { code: string }) => p.code);
const change = (as: Member, id: string, body: object) =>
  call(planRoute.PATCH, "/x", { method: "PATCH", as, params: { id }, body });
const remove = (as: Member, id: string) => call(planRoute.DELETE, "/x", { method: "DELETE", as, params: { id } });

test("anyone with a ticket can show it, but only a business can use it", async () => {
  const id = randomUUID();
  for (const reply of [
    await scan(undefined, newCode()),
    await enter(undefined, newCode()),
    await undo(undefined, newCode()),
    await take(undefined, id),
    await addPlan(undefined, { place_id: id }),
    await call(plansRoute.GET, "/x"),
    await call(passesRoute.GET, "/x"),
    await call(myPasses.GET, "/x"),
    await post(passesRoute.POST, { body: { plan_id: id, name: "A" } }),
    await post(activateRoute.POST, { params: { id } }),
    await post(cancelPass.POST, { params: { id } }),
    await post(ownerCancelPass.POST, { params: { id }, body: { reason: "x" } }),
    await call(planRoute.PATCH, "/x", { method: "PATCH", params: { id }, body: { active: false } }),
    await call(planRoute.DELETE, "/x", { method: "DELETE", params: { id } }),
  ])
    expect(reply.status).toBe(401);
  const visitor = await member();
  for (const reply of [await scan(visitor, newCode()), await enter(visitor, newCode()), await addPlan(visitor, { place_id: id })])
    expect(reply.data.error.code).toBe("no_business");
  expect((await show(newCode())).status).toBe(404);
  expect((await show(`P${newCode()}`)).status).toBe(404);
  expect((await show("nonsense")).status).toBe(400);
});

test("a booking ticket never says whose it is", async () => {
  const { place, booking } = await booked();
  const { data } = await show(booking.code.toLowerCase());
  expect(data).toMatchObject({ code: booking.code, kind: "booking", title: "Bowling", people: 3, state: "ready", place: { name: place.name } });
  expect(JSON.stringify(data)).not.toMatch(/Sara|0612345678|birthday/);
  expect(data).not.toHaveProperty("id");
});

test("a booking ticket works once, even on two phones at once", async () => {
  const { person, booking, guest } = await booked();
  expect((await scan(person, booking.code)).data).toMatchObject({ state: "ready", name: "Sara", note: "A birthday", price: 240, entered: [], canUndo: false });
  const both = await Promise.all([enter(person, booking.code), enter(person, booking.code)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(both.find((r) => r.status === 200)!.data).toMatchObject({ state: "used", canUndo: true, entered: [{ people: 3, date: today }] });
  expect(both.find((r) => r.status === 409)!.data.error).toMatchObject({ code: "used", message: expect.stringContaining("already used") });
  expect((await show(booking.code)).data.state).toBe("used");
  const listed = await call(bookingsRoute.GET, "/x", { as: person });
  expect(listed.data.items).toMatchObject([{ canCancel: false, arrived: expect.stringMatching(/^\d\d:\d\d$/) }]);
  // Nobody cancels what was used.
  await getDb().update(bookings).set({ starts_at: new Date(Date.now() + hour / 2) }).where(eq(bookings.id, booking.id));
  expect((await post(cancelBooking.POST, { as: guest, params: { id: booking.id } })).data.error.code).toBe("too_late");
  expect((await post(ownerCancelBooking.POST, { as: person, params: { id: booking.id }, body: { reason: "x" } })).status).toBe(409);
  // A mistake can be taken back for an hour.
  expect((await undo(person, booking.code)).data).toMatchObject({ state: "ready", entered: [] });
  expect((await undo(person, booking.code)).data.error.code).toBe("too_late");
  await enter(person, booking.code);
  await getDb().update(bookings).set({ checked_in_at: new Date(Date.now() - 2 * hour) }).where(eq(bookings.id, booking.id));
  expect((await undo(person, booking.code)).data.error.code).toBe("too_late");
});

test("a booking ticket only works at its place and on its day", async () => {
  const [late, gone, off, { person: rival }] = await Promise.all([
    booked(72),
    booked(-72),
    booked(0, { status: "cancelled", cancelled_by: "guest" }),
    newVenue(),
  ]);
  expect((await enter(late.person, late.booking.code)).data.error.code).toBe("early");
  expect((await enter(gone.person, gone.booking.code)).data.error.code).toBe("over");
  expect((await enter(off.person, off.booking.code)).data.error.code).toBe("cancelled");
  const now = await booked();
  expect((await scan(rival, now.booking.code)).status).toBe(404);
  expect((await enter(rival, now.booking.code)).status).toBe(404);
  // People have booked already, so a suspension does not leave them outside.
  await getDb().update(owners).set({ suspended: true }).where(eq(owners.id, now.owner.id));
  expect((await enter(now.person, now.booking.code)).status).toBe(200);
});

test("a guest takes a pass, pays at the venue, and uses it", async () => {
  const { person, place, plan } = await withPlan();
  expect((await call(publicPlace.GET, "/x", { params: { slug: place.slug } })).data.passes).toEqual([
    { id: plan.id, description: "", ...card },
  ]);
  const sara = await member();
  const mail = vi.spyOn(email, "postEmail").mockImplementation(() => undefined);
  const { data } = await take(sara, plan.id);
  expect(data.code).toMatch(/^P[2-9A-Z]{8}$/);
  expect(mail.mock.calls.map(([to]) => to)).toEqual([sara.email, person.email]);
  expect(mail.mock.calls[0][1].link).toContain(`/tickets/${data.code}`);
  expect((await take(sara, plan.id)).data.error.code).toBe("already_exists");
  expect(await mine(sara)).toMatchObject([{ code: data.code, state: "waiting", left: 10, valid_until: null, place: { name: place.name } }]);
  expect(JSON.stringify((await show(data.code)).data)).not.toMatch(/Sara|0612/);
  expect((await enter(person, data.code)).data.error.code).toBe("waiting");
  expect(await list(person, "waiting")).toEqual([data.code]);

  mail.mockClear();
  const both = await Promise.all([activate(person, data.id), activate(person, data.id)]);
  expect(both.map((r) => r.status).sort()).toEqual([204, 409]);
  expect(mail.mock.calls.map(([to]) => to)).toEqual([sara.email]);
  mail.mockRestore();
  expect(await list(person, "active")).toEqual([data.code]);
  expect((await enter(person, data.code, { people: 3 })).data).toMatchObject({
    state: "ready",
    name: "Sara",
    left: 7,
    valid_until: addDays(today, 89),
    entered: [{ people: 3, date: today }],
  });
  expect((await enter(person, data.code, { people: 8 })).data.error.message).toBe("Only 7 left on this pass.");
  expect((await enter(person, data.code, { people: 0 })).status).toBe(400);
  expect((await enter(person, data.code, { people: 7 })).data.state).toBe("used");
  expect((await enter(person, data.code)).data.error.code).toBe("used");
  expect(await list(person, "ended")).toEqual([data.code]);
  expect((await undo(person, data.code)).data).toMatchObject({ state: "ready", left: 7 });
  await getDb().update(passEntries).set({ created_at: new Date(Date.now() - 2 * hour) });
  expect((await undo(person, data.code)).data.error.code).toBe("too_late");
});

test("the last entry of a pass is counted once", async () => {
  const { person, plan } = await withPlan({ entries: 1 });
  const { code } = await sell(person, plan.id);
  const both = await Promise.all([enter(person, code), enter(person, code), enter(person, code)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 409, 409]);
});

test("a day pass sold at the desk starts at once and ends that day", async () => {
  const { person, plan } = await withPlan({ entries: null, days: 1 });
  const { id, code } = await sell(person, plan.id);
  for (let i = 0; i < 2; i++)
    expect((await enter(person, code)).data).toMatchObject({ state: "ready", left: null, valid_until: today });
  await getDb().update(passes).set({ valid_until: addDays(today, -1) }).where(eq(passes.id, id));
  expect((await enter(person, code)).data.error.code).toBe("over");
  expect(await list(person, "ended")).toEqual([code]);
  expect(await list(person, "active")).toEqual([]);
});

test("passes are cancelled by their holder before paying, then only by the business", async () => {
  const [{ person, plan }, { person: rival }] = await Promise.all([withPlan(), withPlan()]);
  const [sara, omar] = await Promise.all([member(), member()]);
  const cancel = (as: Member, id: string) => post(cancelPass.POST, { as, params: { id } });
  const first = (await take(sara, plan.id)).data;
  expect((await cancel(omar, first.id)).status).toBe(404);
  expect((await cancel(sara, first.id)).status).toBe(204);
  expect((await activate(person, first.id)).status).toBe(409);
  const second = (await take(sara, plan.id)).data;
  for (const reply of [await activate(rival, second.id), await cancelFor(rival, second.id), await scan(rival, second.code)])
    expect(reply.status).toBe(404);
  await activate(person, second.id);
  expect((await cancel(sara, second.id)).data.error.code).toBe("too_late");
  expect((await cancelFor(person, second.id, " ")).status).toBe(400);
  expect((await cancelFor(person, second.id)).status).toBe(204);
  expect((await cancelFor(person, second.id)).data.error.code).toBe("already_cancelled");
  expect((await enter(person, second.code)).data.error.code).toBe("cancelled");
  expect((await mine(sara))[0]).toMatchObject({ state: "cancelled", cancel_reason: "Refunded." });
  // The reason is between them.
  expect((await show(second.code)).data).not.toHaveProperty("cancel_reason");
});

test("pass plans must make sense, and keep what was sold", async () => {
  const [{ person, place, plan }, { person: rival, place: other }] = await Promise.all([withPlan(), withPlan()]);
  for (const body of [{ name: "" }, { price: -1 }, { entries: 0 }, { days: 0 }, { days: 1.5 }, { sold: 1 }])
    expect((await addPlan(person, { place_id: place.id, ...body })).status, JSON.stringify(body)).toBe(400);
  expect((await addPlan(person, { place_id: other.id })).status).toBe(404);
  expect((await change(rival, plan.id, { price: 1 })).status).toBe(404);
  expect((await change(person, plan.id, {})).status).toBe(400);
  expect((await remove(rival, plan.id)).status).toBe(404);
  const sara = await member();
  await take(sara, plan.id);
  expect((await change(person, plan.id, { price: 650, entries: 5 })).data).toMatchObject({ price: 650, entries: 5 });
  expect(await mine(sara)).toMatchObject([{ price: 500, entries: 10 }]);
  expect((await remove(person, plan.id)).data.error.code).toBe("in_use");
  expect((await call(plansRoute.GET, "/x", { as: person })).data).toMatchObject([{ id: plan.id, sold: 1 }]);
  const unused = (await addPlan(person, { place_id: place.id })).data;
  expect((await remove(person, unused.id)).status).toBe(204);
});

test("passes are only taken where visitors can see them", async () => {
  const { person, owner, place, plan } = await withPlan();
  const as = await member();
  const gone = async () => expect((await take(as, plan.id)).status).toBe(404);
  await change(person, plan.id, { active: false });
  await gone();
  await change(person, plan.id, { active: true });
  await getDb().update(places).set({ published: false }).where(eq(places.id, place.id));
  await gone();
  await getDb().update(places).set({ published: true }).where(eq(places.id, place.id));
  await getDb().update(owners).set({ suspended: true }).where(eq(owners.id, owner.id));
  await gone();
  expect((await post(passesRoute.POST, { as: person, body: { plan_id: plan.id, name: "A" } })).data.error.code).toBe("suspended");
  await getDb().update(owners).set({ suspended: false }).where(eq(owners.id, owner.id));
  for (const body of [{ name: "" }, { phone: "call" }, { price: 1 }])
    expect((await take(as, plan.id, body)).status).toBe(400);
  for (let i = 0; i < 5; i++) {
    const { data } = await take(as, plan.id);
    await post(cancelPass.POST, { as, params: { id: data.id } });
  }
  expect((await take(as, plan.id)).data.error).toMatchObject({ code: "daily_limit", message: expect.stringContaining("passes") });
});

test("a deleted account drops unpaid passes, and a paid one keeps no name", async () => {
  const [{ person, plan }, { plan: other }] = await Promise.all([withPlan(), withPlan()]);
  const sara = await member();
  const paid = (await take(sara, plan.id)).data;
  await activate(person, paid.id);
  const waiting = (await take(sara, other.id)).data;
  expect((await auth("/delete-user", { password }, { as: sara })).status).toBe(200);
  const row = async (id: string) => (await getDb().select().from(passes).where(eq(passes.id, id)))[0];
  expect(await row(paid.id)).toMatchObject({ status: "active", user_id: null, name: "", phone: "" });
  expect(await row(waiting.id)).toMatchObject({ status: "cancelled", cancelled_by: "guest", name: "" });
  // Cancelling it now has nobody to tell.
  expect((await cancelFor(person, paid.id)).status).toBe(204);
});

test("a business whose passes still work cannot disappear", async () => {
  const { person, plan } = await withPlan();
  const { id } = await sell(person, plan.id);
  expect((await auth("/delete-user", { password }, { as: person })).data.code).toBe("HAS_BOOKINGS");
  const byAdmin = () => call(adminMember.DELETE, "/x", { method: "DELETE", as: admin, params: { id: person.id } });
  expect((await byAdmin()).data.error.code).toBe("has_bookings");
  await cancelFor(person, id);
  expect((await byAdmin()).status).toBe(204);
});
