import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test, vi } from "vitest";
import * as adminMember from "@/app/api/admin/members/[id]/route";
import * as resourceRow from "@/app/api/admin/[resource]/route";
import * as guestTimes from "@/app/api/booking-offers/[id]/times/route";
import * as cancelRoute from "@/app/api/bookings/[id]/cancel/route";
import * as bookRoute from "@/app/api/bookings/route";
import * as ownerCancel from "@/app/api/business/bookings/[id]/cancel/route";
import * as ownerBookings from "@/app/api/business/bookings/route";
import * as offerRoute from "@/app/api/business/offers/[id]/route";
import * as ownerTimes from "@/app/api/business/offers/[id]/times/route";
import * as offersRoute from "@/app/api/business/offers/route";
import * as closureRoute from "@/app/api/business/places/[id]/closures/[day]/route";
import * as myBookings from "@/app/api/me/bookings/route";
import * as publicPlace from "@/app/api/places/[slug]/route";
import { addDays, bookingDays, localTime, toInstant } from "@/lib/booking";
import { days } from "@/lib/visit";
import { getDb } from "@/server/db/client";
import { bookings, bookingOffers, owners, places, users } from "@/server/db/schema";
import * as email from "@/server/email";
import { auth, call, member, newPlace, password, type Member } from "./helpers";

let admin: Member;
beforeAll(async () => {
  admin = await member({ admin: true });
});
const today = localTime(new Date()).date;
const soon = addDays(today, 3);
const at = (hour: number, day = soon) => toInstant(day, hour * 60)!.toISOString();
const schedule = Object.fromEntries(days.map((day) => [day, { open: "10:00", close: "14:00" }]));

async function venue(fields: Parameters<typeof newPlace>[0] = {}) {
  const person = await member();
  const [owner] = await getDb()
    .insert(owners)
    .values({ user_id: person.id, name: "Bowling SARL", email: person.email })
    .returning();
  const place = await newPlace({ owner_id: owner.id, visit: { schedule }, ...fields });
  return { person, owner, place };
}
const lane = {
  name: "Bowling",
  price_per: "person",
  capacity: 4,
  max_people: 4,
  rates: [{ minutes: 60, price: 80 }],
  notice_minutes: 0,
};
const addOffer = (as: Member | undefined, body: object) =>
  call(offersRoute.POST, "/x", { method: "POST", as, body: { ...lane, ...body } });
const changeOffer = (as: Member, id: string, body: object) =>
  call(offerRoute.PATCH, "/x", { method: "PATCH", as, params: { id }, body });
async function bookable(offer: object = {}, fields: Parameters<typeof newPlace>[0] = {}) {
  const made = await venue(fields);
  const reply = await addOffer(made.person, { place_id: made.place.id, ...offer });
  expect(reply.status, JSON.stringify(reply.data)).toBe(200);
  return { ...made, offer: reply.data as typeof bookingOffers.$inferSelect };
}
const guest = { name: "Sara", phone: "0612 34 56 78" };
const book = (as: Member | undefined, offer_id: string, body: object = {}) =>
  call(bookRoute.POST, "/x", {
    method: "POST",
    as,
    body: { offer_id, minutes: 60, start: at(10), people: 1, ...guest, ...body },
  });
const cancel = (as: Member | undefined, id: string) =>
  call(cancelRoute.POST, "/x", { method: "POST", as, params: { id } });
const cancelFor = (as: Member, id: string, reason = "A leak.") =>
  call(ownerCancel.POST, "/x", { method: "POST", as, params: { id }, body: { reason } });
const timesOf = (id: string, query: object, as?: Member) => {
  const path = `/x?${new URLSearchParams({ minutes: "60", ...query } as Record<string, string>)}`;
  return as
    ? call(ownerTimes.GET, path, { as, params: { id } })
    : call(guestTimes.GET, path, { params: { id } });
};
const left = async (id: string) =>
  (await timesOf(id, { date: soon })).data.times.map((t: { left: number }) => t.left);
const agenda = (as: Member, query = "") => call(ownerBookings.GET, `/x${query}`, { as });
const mine = async (as: Member) => (await call(myBookings.GET, "/x", { as })).data;
const page = async (slug: string) => (await call(publicPlace.GET, "/x", { params: { slug } })).data;
const closure = (method: "PUT" | "DELETE", as: Member, id: string, day: string) =>
  call(closureRoute[method], "/x", { method, as, params: { id, day } });
const move = (id: string, hours: number) =>
  getDb()
    .update(bookings)
    .set({
      starts_at: new Date(Date.now() + hours * 3_600_000),
      ends_at: new Date(Date.now() + (hours + 1) * 3_600_000),
    })
    .where(eq(bookings.id, id));

test("everything about bookings needs an account, except looking", async () => {
  const id = randomUUID();
  for (const reply of [
    await addOffer(undefined, { place_id: id }),
    await book(undefined, id),
    await cancel(undefined, id),
    await call(myBookings.GET, "/x"),
    await call(offersRoute.GET, "/x"),
    await call(ownerBookings.GET, "/x"),
    await call(ownerBookings.POST, "/x", { method: "POST", body: {} }),
    await call(ownerTimes.GET, "/x", { params: { id } }),
    await call(offerRoute.PATCH, "/x", { method: "PATCH", params: { id }, body: { active: false } }),
    await call(offerRoute.DELETE, "/x", { method: "DELETE", params: { id } }),
    await call(ownerCancel.POST, "/x", { method: "POST", params: { id }, body: { reason: "x" } }),
    await call(closureRoute.PUT, "/x", { method: "PUT", params: { id, day: soon } }),
    await call(closureRoute.DELETE, "/x", { method: "DELETE", params: { id, day: soon } }),
  ])
    expect(reply.status).toBe(401);
  const visitor = await member();
  for (const reply of [
    await addOffer(visitor, { place_id: id }),
    await call(offersRoute.GET, "/x", { as: visitor }),
    await agenda(visitor),
    await cancelFor(visitor, id),
  ])
    expect(reply.data.error.code).toBe("no_business");
});

test("someone books a time, and both sides are told", async () => {
  const { person, place, offer } = await bookable({ description: "Shoes included." });
  expect((await page(place.slug)).bookable).toEqual([
    {
      id: offer.id,
      name: "Bowling",
      description: "Shoes included.",
      price_per: "person",
      capacity: 4,
      max_people: 4,
      rates: lane.rates,
    },
  ]);
  const { data: open } = await timesOf(offer.id, { date: soon });
  expect(open.days).toContain(soon);
  expect(open.times.map((t: { time: string }) => t.time)).toEqual(["10:00", "11:00", "12:00", "13:00"]);

  const sara = await member();
  const post = vi.spyOn(email, "postEmail").mockImplementation(() => undefined);
  const { status, data } = await book(sara, offer.id, { people: 3, note: "A birthday" });
  const sent = post.mock.calls;
  post.mockRestore();
  expect(status).toBe(200);
  expect(data.code).toMatch(/^[2-9A-Z]{8}$/);
  expect(sent.map(([to]) => to)).toEqual([sara.email, person.email]);
  for (const [, message] of sent) {
    expect(message.text).toContain(data.code);
    expect(message.text).toContain("240 MAD");
  }
  expect(sent[1][1].text).toContain("A birthday");
  expect(sent[1][1].text).not.toContain(sara.email);

  expect(await left(offer.id)).toEqual([1, 4, 4, 4]);
  expect(await mine(sara)).toMatchObject({
    coming: [{ code: data.code, price: 240, people: 3, canCancel: true, when: { date: soon, from: "10:00", to: "11:00" }, place: { name: place.name, slug: place.slug } }],
    past: [],
  });
  const { items, more } = (await agenda(person)).data;
  expect(more).toBe(false);
  expect(items).toMatchObject([{ code: data.code, when: { date: soon, from: "10:00", to: "11:00" }, ...guest, note: "A birthday", place_name: place.name }]);
  expect(JSON.stringify(items)).not.toContain(sara.email);
});

test("two people cannot take the last place", async () => {
  const { offer } = await bookable({ capacity: 5 });
  const people = await Promise.all(Array.from({ length: 6 }, () => member()));
  // They all want two of the five places, at the same moment.
  const replies = await Promise.all(people.map((as) => book(as, offer.id, { people: 2 })));
  expect(replies.map((r) => r.status).sort()).toEqual([200, 200, 409, 409, 409, 409]);
  expect(replies.find((r) => r.status === 409)!.data.error.code).toBe("full");
  expect(await left(offer.id)).toEqual([1, 5, 5, 5]);
  // One place is left, and only one of them gets it.
  const last = await Promise.all((await Promise.all([member(), member()])).map((as) => book(as, offer.id)));
  expect(last.map((r) => r.status).sort()).toEqual([200, 409]);
});

test("durations of one offer share its capacity", async () => {
  const { offer } = await bookable({
    capacity: 1,
    max_people: 1,
    rates: [{ minutes: 120, price: 150 }, { minutes: 60, price: 80 }],
  });
  expect(offer.rates.map((r) => r.minutes)).toEqual([60, 120]);
  const [first, second] = await Promise.all([member(), member()]);
  expect((await book(first, offer.id, { start: at(11), minutes: 120 })).status).toBe(200);
  expect(await left(offer.id)).toEqual([1, 0, 0, 1]);
  expect((await book(second, offer.id, { start: at(10), minutes: 120 })).data.error.code).toBe("full");
  expect((await book(second, offer.id, { start: at(10) })).status).toBe(200);
  expect((await timesOf(offer.id, { date: soon, minutes: "120" })).data).toMatchObject({
    date: soon,
    times: [{ free: false }, { free: false }, { free: false }],
  });
  expect((await timesOf(offer.id, { minutes: "120" })).data.days).not.toContain(soon);
});

test("a group takes as many lanes as it needs", async () => {
  const { offer } = await bookable({ price_per: "group", capacity: 2, max_people: 6, rates: [{ minutes: 60, price: 200 }] });
  const [first, second] = await Promise.all([member(), member()]);
  expect((await book(first, offer.id, { people: 13 })).status).toBe(400);
  expect((await timesOf(offer.id, { people: "13" })).status).toBe(400);
  await book(second, offer.id, { people: 2 });
  expect((await book(first, offer.id, { people: 7 })).data.error.code).toBe("full");
  expect((await book(first, offer.id, { people: 7, start: at(11) })).status).toBe(200);
  expect((await mine(first)).coming).toMatchObject([{ price: 400, people: 7 }]);
});

test("only the times on offer can be booked", async () => {
  const { person, place, offer } = await bookable({ notice_minutes: 24 * 60 });
  const as = await member();
  const refused = async (body: object, code: string) =>
    expect((await book(as, offer.id, body)).data.error.code, JSON.stringify(body)).toBe(code);
  for (const start of [at(9), at(14), at(10).replace(":00:00", ":05:00"), at(10, today), at(10, addDays(today, -2)), at(10, addDays(today, bookingDays + 1))])
    await refused({ start }, "not_available");
  for (const body of [{ minutes: 90 }, { people: 5 }, { people: 0 }, { people: 1.5 }, { name: " " }, { phone: "call" }, { start: "soon" }, { price: 1 }])
    await refused(body, "invalid");
  expect((await timesOf(offer.id, {})).data.date > today).toBe(true);
  expect((await timesOf(offer.id, { date: "tomorrow" })).status).toBe(400);
  expect((await timesOf(offer.id, { date: addDays(today, 90) })).data.date > today).toBe(true);

  expect((await closure("PUT", person, place.id, soon)).data).toEqual({ booked: 0 });
  await refused({}, "not_available");
  expect((await timesOf(offer.id, { date: soon })).data.times).toEqual([]);
  expect((await closure("DELETE", person, place.id, soon)).status).toBe(204);
  expect((await book(as, offer.id)).status).toBe(200);
  await refused({}, "already_exists");
});

test("nothing can be booked where nobody would see it", async () => {
  const { person, owner, place, offer } = await bookable();
  const as = await member();
  const gone = async () => {
    expect((await book(as, offer.id)).status).toBe(404);
    expect((await timesOf(offer.id, {})).status).toBe(404);
  };
  await changeOffer(person, offer.id, { active: false });
  expect((await page(place.slug)).bookable).toEqual([]);
  await gone();
  await changeOffer(person, offer.id, { active: true });
  await getDb().update(places).set({ published: false }).where(eq(places.id, place.id));
  await gone();
  await getDb().update(places).set({ published: true }).where(eq(places.id, place.id));
  // Without an account behind it, nobody would read the booking.
  await getDb().update(owners).set({ user_id: null }).where(eq(owners.id, owner.id));
  expect((await page(place.slug)).bookable).toEqual([]);
  await gone();
  expect((await book(as, randomUUID())).status).toBe(404);
});

test("ten bookings a day are enough", async () => {
  const { offer } = await bookable({ capacity: 20, max_people: 20 });
  const as = await member();
  for (let i = 0; i < 10; i++)
    expect((await book(as, offer.id, { start: at(10 + (i % 4), addDays(soon, Math.floor(i / 4))) })).status).toBe(200);
  expect((await book(as, offer.id, { start: at(10, addDays(soon, 9)) })).status).toBe(429);
});

test("guests cancel until it starts, which frees the time", async () => {
  const { person, offer } = await bookable({ capacity: 1, max_people: 1 });
  const [sara, omar] = await Promise.all([member(), member()]);
  const { data } = await book(sara, offer.id);
  expect((await cancel(omar, data.id)).status).toBe(404);
  const post = vi.spyOn(email, "postEmail").mockImplementation(() => undefined);
  expect((await cancel(sara, data.id)).status).toBe(204);
  expect(post.mock.calls.map(([to]) => to)).toEqual([person.email]);
  post.mockRestore();
  expect((await cancel(sara, data.id)).data.error.code).toBe("already_cancelled");
  expect((await agenda(person)).data.items).toEqual([]);
  expect((await agenda(person, "?view=cancelled")).data.items).toMatchObject([{ cancelled_by: "guest" }]);
  expect((await book(omar, offer.id)).status).toBe(200);
  // The same person can come back to a time they cancelled.
  await cancel(omar, (await mine(omar)).coming[0].id);
  const again = await book(sara, offer.id);
  expect(again.status).toBe(200);
  await move(again.data.id, -0.5);
  expect((await cancel(sara, again.data.id)).data.error.code).toBe("too_late");
  await move(again.data.id, -5);
  expect((await mine(sara)).past).toMatchObject([{ code: again.data.code }]);
  expect((await agenda(person, "?view=past")).data.items).toMatchObject([{ code: again.data.code }]);
  expect((await cancelFor(person, again.data.id)).data.error.code).toBe("too_late");
});

test("owners cancel with a reason, even while suspended", async () => {
  const [{ person, owner, place, offer }, { person: rival }] = await Promise.all([bookable(), bookable()]);
  const sara = await member();
  const { data } = await book(sara, offer.id);
  expect((await cancelFor(rival, data.id)).status).toBe(404);
  expect((await agenda(rival)).data.items).toEqual([]);
  expect((await cancelFor(person, data.id, " ")).status).toBe(400);
  await getDb().update(owners).set({ suspended: true }).where(eq(owners.id, owner.id));
  expect((await agenda(person)).data.items).toHaveLength(1);
  expect((await call(offersRoute.GET, "/x", { as: person })).data.offers).toMatchObject([{ coming: 1 }]);
  for (const reply of [
    await addOffer(person, { place_id: place.id }),
    await changeOffer(person, offer.id, { active: false }),
    await closure("PUT", person, place.id, soon),
    await timesOf(offer.id, {}, person),
  ])
    expect(reply.data.error.code).toBe("suspended");
  // Their guest still sees where they were going.
  expect((await mine(sara)).coming).toMatchObject([{ place: { name: place.name, slug: null } }]);
  const post = vi.spyOn(email, "postEmail").mockImplementation(() => undefined);
  expect((await cancelFor(person, data.id)).status).toBe(204);
  expect(post.mock.calls).toMatchObject([[sara.email, { text: expect.stringContaining("A leak.") }]]);
  post.mockRestore();
  expect((await mine(sara)).coming).toMatchObject([
    { status: "cancelled", cancelled_by: "business", cancel_reason: "A leak." },
  ]);
});

test("owners add people who call or walk in", async () => {
  const { person, place, offer } = await bookable({ capacity: 2, max_people: 2, notice_minutes: 7 * 24 * 60 });
  const add = (body: object, as = person) =>
    call(ownerBookings.POST, "/x", {
      method: "POST",
      as,
      body: { offer_id: offer.id, minutes: 60, start: at(10), people: 1, name: "Walk-in", ...body },
    });
  // Guests need a week. The owner does not.
  expect((await book(await member(), offer.id)).data.error.code).toBe("not_available");
  expect((await timesOf(offer.id, { date: soon }, person)).data.times).toHaveLength(4);
  const { data } = await add({});
  expect((await add({ people: 2 })).data.error.code).toBe("full");
  // Two walk-ins without an account can come at the same time.
  expect((await add({})).status).toBe(200);
  expect((await add({}, (await venue()).person)).status).toBe(404);
  expect((await agenda(person, `?place=${place.id}&date=${soon}`)).data.items).toHaveLength(2);
  expect((await agenda(person, `?date=${addDays(soon, 1)}`)).data.items).toEqual([]);
  const post = vi.spyOn(email, "postEmail").mockImplementation(() => undefined);
  expect((await cancelFor(person, data.id)).status).toBe(204);
  expect(post).not.toHaveBeenCalled();
  post.mockRestore();
});

test("offers must make sense", async () => {
  const { person, place } = await venue();
  const { place: other } = await venue();
  for (const body of [
    { name: " " },
    { capacity: 0 },
    { capacity: 2, max_people: 3 },
    { rates: [] },
    { rates: [{ minutes: 60, price: 1 }, { minutes: 60, price: 2 }] },
    { rates: [{ minutes: 5, price: 1 }] },
    { rates: [{ minutes: 60, price: -1 }] },
    { step_minutes: 7 },
    { notice_minutes: -1 },
    { price_per: "table" },
    { schedule: {} },
    { schedule: { Monday: { open: "10:00", close: "10:00" } } },
    { code: "x" },
  ])
    expect((await addOffer(person, { place_id: place.id, ...body })).status, JSON.stringify(body)).toBe(400);
  expect((await addOffer(person, { place_id: other.id })).status).toBe(404);
  const { person: closed, place: noHours } = await venue({ visit: null });
  expect((await addOffer(closed, { place_id: noHours.id })).status).toBe(400);
  expect((await addOffer(closed, { place_id: noHours.id, schedule })).status).toBe(200);
});

test("changes to an offer leave earlier bookings as agreed", async () => {
  const [{ person, place, offer }, { person: rival }] = await Promise.all([bookable(), bookable()]);
  const sara = await member();
  await book(sara, offer.id, { people: 4 });
  expect((await changeOffer(rival, offer.id, { capacity: 1 })).status).toBe(404);
  for (const body of [{}, { max_people: 9 }, { price_per: "group" }, { place_id: place.id }])
    expect((await changeOffer(person, offer.id, body)).status, JSON.stringify(body)).toBe(400);
  const changed = await changeOffer(person, offer.id, {
    name: "Night bowling",
    capacity: 2,
    max_people: 2,
    rates: [{ minutes: 60, price: 99.999 }],
  });
  expect(changed.data).toMatchObject({ name: "Night bowling", rates: [{ minutes: 60, price: 100 }] });
  expect((await mine(sara)).coming).toMatchObject([{ offer_name: "Bowling", price: 320 }]);
  expect(await left(offer.id)).toEqual([0, 2, 2, 2]);
  // Without opening hours it can still be paused, but not started again.
  await getDb().update(places).set({ visit: null }).where(eq(places.id, place.id));
  expect((await changeOffer(person, offer.id, { active: false })).status).toBe(200);
  expect((await changeOffer(person, offer.id, { active: true })).status).toBe(400);
});

test("what people booked cannot be deleted", async () => {
  const { person, place, offer } = await bookable();
  const { data: unused } = await addOffer(person, { place_id: place.id });
  const remove = (id: string) =>
    call(offerRoute.DELETE, "/x", { method: "DELETE", as: person, params: { id } });
  await book(await member(), offer.id);
  expect((await remove(offer.id)).data.error.code).toBe("in_use");
  expect((await remove(unused.id)).status).toBe(204);
  expect((await remove(unused.id)).status).toBe(404);
  const gone = await call(resourceRow.DELETE, `/x?id=${place.id}`, {
    method: "DELETE",
    as: admin,
    params: { resource: "places" },
  });
  expect(gone.data.error.code).toBe("in_use");
});

test("a day off warns about bookings already made", async () => {
  const [{ person, place, offer }, { person: rival }] = await Promise.all([bookable(), bookable()]);
  await book(await member(), offer.id);
  expect((await closure("PUT", person, place.id, soon)).data).toEqual({ booked: 1 });
  expect((await closure("PUT", person, place.id, soon)).status).toBe(200);
  expect((await call(offersRoute.GET, "/x", { as: person })).data.closures).toEqual([{ place_id: place.id, day: soon }]);
  expect((await agenda(person)).data.items).toHaveLength(1);
  expect((await closure("PUT", rival, place.id, soon)).status).toBe(404);
  expect((await closure("PUT", person, place.id, addDays(today, -1))).status).toBe(400);
  expect((await closure("PUT", person, place.id, "someday")).status).toBe(400);
});

test("a deleted account gives its times back and leaves no name behind", async () => {
  const { person, offer } = await bookable();
  const sara = await member();
  const [old, coming] = [await book(sara, offer.id, { start: at(11) }), await book(sara, offer.id)];
  await move(old.data.id, -30);
  expect((await auth("/delete-user", { password }, { as: sara })).status).toBe(200);
  const rows = await getDb().select().from(bookings).where(eq(bookings.offer_id, offer.id));
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row).toMatchObject({ user_id: null, name: "", phone: "", note: "" });
  expect(rows.find((row) => row.id === coming.data.id)).toMatchObject({ status: "cancelled", cancelled_by: "guest" });
  expect(rows.find((row) => row.id === old.data.id)).toMatchObject({ status: "confirmed" });
  expect((await agenda(person, "?view=past")).data.items).toMatchObject([{ name: "" }]);
});

test("a business with bookings to honour cannot disappear", async () => {
  const { person, offer } = await bookable();
  const { data } = await book(await member(), offer.id);
  const own = await auth("/delete-user", { password }, { as: person });
  expect(own).toMatchObject({ status: 409, data: { code: "HAS_BOOKINGS" } });
  const byAdmin = () =>
    call(adminMember.DELETE, "/x", { method: "DELETE", as: admin, params: { id: person.id } });
  expect((await byAdmin()).data.error.code).toBe("has_bookings");
  await cancelFor(person, data.id);
  expect((await byAdmin()).status).toBe(204);
  expect(await getDb().$count(users, eq(users.id, person.id))).toBe(0);
});
