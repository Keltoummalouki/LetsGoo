import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import * as adminMember from "@/app/api/admin/members/[id]/route";
import * as adminRequest from "@/app/api/admin/requests/[id]/route";
import * as resourceRoute from "@/app/api/admin/[resource]/route";
import * as choicesRoute from "@/app/api/business/choices/route";
import * as photosRoute from "@/app/api/business/photos/route";
import * as placeRoute from "@/app/api/business/places/[id]/route";
import * as requestRoute from "@/app/api/business/requests/[id]/route";
import * as requestsRoute from "@/app/api/business/requests/route";
import * as businessRoute from "@/app/api/business/route";
import * as me from "@/app/api/me/route";
import * as publicPlace from "@/app/api/places/[slug]/route";
import * as reviewRoute from "@/app/api/reviews/[id]/route";
import * as reviewsRoute from "@/app/api/reviews/route";
import { getDb } from "@/server/db/client";
import { memberActivity, owners, placeRequests, places, reviews } from "@/server/db/schema";
import { isUpload } from "@/server/photos";
import { auth, call, linksSent, member, newPlace, newReview, password, site, type Member } from "./helpers";

let admin: Member;
let folder: string;
beforeAll(async () => {
  folder = process.env.UPLOADS_DIR = await mkdtemp(join(tmpdir(), "letsgoo-owner-photos-"));
  admin = await member({ admin: true });
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const details = { business_name: "Bowling SARL", phone: "+212 522 00 00 00", proof: "I am the manager." };
const ask = (as: Member | undefined, body: object) =>
  call(requestsRoute.POST, "/api/business/requests", { method: "POST", as, body: { ...details, ...body } });
const withdraw = (as: Member, id: string) =>
  call(requestRoute.DELETE, "/x", { method: "DELETE", params: { id }, as });
const answer = (id: string, body: object, as: Member | undefined = admin) =>
  call(adminRequest.PATCH, "/x", { method: "PATCH", params: { id }, as, body });
const mine = async (as: Member) => (await call(businessRoute.GET, "/api/business", { as })).data;
const profile = (as: Member, body: object) =>
  call(businessRoute.PATCH, "/api/business", { method: "PATCH", as, body });
const change = (as: Member | undefined, id: string, body: object) =>
  call(placeRoute.PATCH, "/x", { method: "PATCH", params: { id }, as, body });
const seen = async (slug: string) => call(publicPlace.GET, "/x", { params: { slug } });
const suspend = (ownerId: string, suspended = true) =>
  getDb().update(owners).set({ suspended }).where(eq(owners.id, ownerId));
const row = async (id: string) => (await getDb().select().from(places).where(eq(places.id, id)))[0];
const newArea = async () => {
  const { category, city, neighborhood } = await newPlace();
  return { category, city, neighborhood, address: "12 rue du Port" };
};
// Someone whose request was approved, and their place.
async function ownerWithPlace(fields: Parameters<typeof newPlace>[0] = {}) {
  const [person, place] = await Promise.all([member(), newPlace(fields)]);
  const { data } = await ask(person, { place_id: place.id });
  expect((await answer(data.id, { status: "approved" })).status).toBe(200);
  return { person, place };
}

test("visitors cannot use the business pages, and members have nothing there yet", async () => {
  const id = randomUUID();
  for (const reply of [
    await call(businessRoute.GET, "/x"),
    await call(businessRoute.PATCH, "/x", { method: "PATCH", body: { name: "A" } }),
    await call(choicesRoute.GET, "/x"),
    await call(photosRoute.POST, "/x", { method: "POST" }),
    await call(requestRoute.DELETE, "/x", { method: "DELETE", params: { id } }),
    await ask(undefined, { place_id: id }),
    await change(undefined, id, { tips: "Hi" }),
    await call(adminRequest.PATCH, "/x", { method: "PATCH", params: { id }, body: { status: "approved" } }),
  ])
    expect(reply.status).toBe(401);
  const visitor = await member();
  expect((await answer(id, { status: "approved" }, visitor)).status).toBe(403);
  expect((await change(visitor, id, { tips: "Hi" })).data.error.code).toBe("no_business");
  expect((await profile(visitor, { name: "A" })).status).toBe(403);
  expect(await mine(visitor)).toEqual({ owner: null, places: [], requests: [] });
});

test("someone asks for their place, and manages it once approved", async () => {
  const [person, place] = await Promise.all([member(), newPlace()]);
  const own = await newReview(place, person);
  const asked = await ask(person, { place_id: place.id });
  expect(asked.data).toMatchObject({ status: "pending" });
  expect((await ask(person, { place_id: place.id })).data.error.code).toBe("already_exists");
  expect(await mine(person)).toMatchObject({
    owner: null,
    places: [],
    requests: [{ name: place.name, slug: place.slug, isNew: false, status: "pending" }],
  });
  const listed = await call(resourceRoute.GET, "/x", { params: { resource: "requests" }, as: admin });
  expect(listed.data).toContainEqual(
    expect.objectContaining({ id: asked.data.id, email: person.email, ...details }),
  );
  expect((await seen(place.slug)).data.managed).toBe(false);

  const links = await linksSent(async () => {
    expect((await answer(asked.data.id, { status: "approved" })).status).toBe(200);
  });
  expect(links).toEqual([`${site}/business`]);
  expect((await answer(asked.data.id, { status: "approved" })).data.error.code).toBe("already_answered");
  const after = await mine(person);
  expect(after).toMatchObject({
    owner: { name: details.business_name, email: person.email, suspended: false },
    places: [{ id: place.id }],
    requests: [{ status: "approved" }],
  });
  expect(after.owner).not.toHaveProperty("notes");
  expect((await call(me.GET, "/api/me", { as: person })).data.user.business).toBe(true);
  const page = (await seen(place.slug)).data;
  expect(page.managed).toBe(true);
  expect(page.place).not.toHaveProperty("owner_id");

  // Nobody reviews their own business, before or after.
  const [review] = await getDb().select().from(reviews).where(eq(reviews.id, own.id));
  expect(review.status).toBe("hidden");
  const text = { rating: 5, body: "The best bowling in town!" };
  expect((await call(reviewRoute.PATCH, "/x", { method: "PATCH", params: { id: own.id }, as: person, body: text })).status).toBe(403);
  await getDb().delete(reviews).where(eq(reviews.id, own.id));
  expect((await call(reviewsRoute.POST, "/x", { method: "POST", as: person, body: { place_id: place.id, ...text } })).status).toBe(403);
});

test("a refusal needs a reason, which the person can read", async () => {
  const [person, place] = await Promise.all([member(), newPlace()]);
  const { data } = await ask(person, { place_id: place.id });
  expect((await answer(data.id, { status: "refused", answer: " " })).status).toBe(400);
  expect((await answer(data.id, { status: "refused", answer: "Send us a work email." })).status).toBe(200);
  expect(await mine(person)).toMatchObject({
    owner: null,
    requests: [{ status: "refused", answer: "Send us a work email." }],
  });
  // They can try again.
  expect((await ask(person, { place_id: place.id })).status).toBe(200);
  expect((await answer(randomUUID(), { status: "approved" })).status).toBe(404);
});

test("a new place starts as a draft of its owner", async () => {
  const person = await member();
  const area = await newArea();
  const name = `Café ${randomUUID().slice(0, 8)}`;
  const slug = name.toLowerCase().replace("café ", "cafe-");
  await newPlace({ slug });
  const request = async (proposal: object) => {
    const { data } = await ask(person, { proposal });
    expect((await answer(data.id, { status: "approved" })).status).toBe(200);
  };
  await request({ ...area, name });
  await request({ ...area, name: "مقهى" });
  const { places: owned, requests } = await mine(person);
  expect(owned).toHaveLength(2);
  for (const place of owned) expect(place).toMatchObject({ published: false, address: area.address });
  // The link was taken, and Arabic leaves no letters for one.
  const links = owned.map((place: { slug: string }) => place.slug);
  expect(links).toContainEqual(expect.stringMatching(`^${slug}-[0-9a-f]{8}$`));
  expect(links).toContainEqual(expect.stringMatching(/^place-[0-9a-f]{8}$/));
  expect(requests).toMatchObject([{ isNew: true, slug: null }, { isNew: true, slug: null }]);
  expect((await seen(owned[0].slug)).status).toBe(404);
});

test("requests that make no sense are refused", async () => {
  const [person, place, draft] = await Promise.all([member(), newPlace(), newPlace({ published: false })]);
  const area = await newArea();
  const proposal = { ...area, name: "A place" };
  for (const body of [
    {},
    { place_id: place.id, proposal },
    { place_id: place.id, phone: "call me" },
    { place_id: place.id, proof: "Trust me" },
    { place_id: place.id, status: "approved" },
    { proposal: { ...proposal, category: "No such" } },
    { proposal: { ...proposal, neighborhood: "No such" } },
  ])
    expect((await ask(person, body)).status, JSON.stringify(body)).toBe(400);
  expect((await ask(person, { place_id: draft.id })).status).toBe(404);
  const { data } = await call(choicesRoute.GET, "/x", { as: person });
  expect(data.categories).toContain(area.category);
  expect(data.areas).toContainEqual({ city: area.city, name: area.neighborhood });
});

test("a proposal whose category is gone waits instead of failing silently", async () => {
  const person = await member();
  const { data } = await ask(person, { proposal: { ...(await newArea()), name: "Later" } });
  await getDb()
    .update(placeRequests)
    .set({ proposal: { ...(await newArea()), name: "Later", category: "Gone" } })
    .where(eq(placeRequests.id, data.id));
  expect((await answer(data.id, { status: "approved" })).data.error.code).toBe("changed");
  expect(await mine(person)).toMatchObject({ owner: null, requests: [{ status: "pending" }] });
});

test("people take back only their own open requests, and send five a day", async () => {
  const [person, other] = await Promise.all([member(), member()]);
  const sent: string[] = [];
  for (let i = 0; i < 5; i++) sent.push((await ask(person, { place_id: (await newPlace()).id })).data.id);
  expect((await ask(person, { place_id: (await newPlace()).id })).status).toBe(429);
  expect((await withdraw(other, sent[0])).status).toBe(404);
  expect((await withdraw(person, sent[0])).status).toBe(204);
  await answer(sent[1], { status: "refused", answer: "No." });
  expect((await withdraw(person, sent[1])).status).toBe(404);
  expect((await mine(person)).requests).toHaveLength(4);
});

test("a managed place cannot be taken over", async () => {
  const [first, second, place] = await Promise.all([member(), member(), newPlace()]);
  const requests = [await ask(first, { place_id: place.id }), await ask(second, { place_id: place.id })];
  // Two administrators approve different people at the same moment.
  const replies = await Promise.all(requests.map(({ data }) => answer(data.id, { status: "approved" })));
  expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409]);
  const [winner, loser] = replies[0].status === 200 ? [first, second] : [second, first];
  expect((await mine(winner)).places).toHaveLength(1);
  // The losing approval left nothing behind.
  expect(await mine(loser)).toMatchObject({ owner: null, places: [], requests: [{ status: "pending" }] });
  expect((await ask(winner, { place_id: place.id })).data.error.code).toBe("already_yours");
  expect((await ask(await member(), { place_id: place.id })).data.error.code).toBe("managed");
});

test("approving replaces a contact record, but not a suspended owner", async () => {
  const [contact, banned] = await getDb()
    .insert(owners)
    .values([{ name: "Contact" }, { name: "Banned" }])
    .returning();
  const [person, place, blocked] = await Promise.all([
    member(),
    newPlace({ owner_id: contact.id }),
    newPlace({ owner_id: banned.id }),
  ]);
  const requests = [await ask(person, { place_id: place.id }), await ask(person, { place_id: blocked.id })];
  await suspend(banned.id);
  expect((await answer(requests[0].data.id, { status: "approved" })).status).toBe(200);
  expect((await answer(requests[1].data.id, { status: "approved" })).data.error.code).toBe("managed");
  expect((await mine(person)).places).toMatchObject([{ id: place.id }]);
});

test("owners change their page at once, but only their part of it", async () => {
  const { person, place } = await ownerWithPlace({
    image: "https://photos.example.com/old.jpg",
    visit: { franchise: "Big Brand", photos: ["/images/old.webp"] },
  });
  const schedule = { Monday: { open: "10:00", close: "18:00" } };
  const reply = await change(person, place.id, {
    description: "Now with ten lanes.",
    price: 90,
    image: place.image,
    visit: { schedule, photos: ["/images/old.webp"] },
  });
  expect(reply.status).toBe(200);
  const { data } = await seen(place.slug);
  expect(data.place).toMatchObject({
    description: "Now with ten lanes.",
    price: 90,
    visit: { schedule, franchise: "Big Brand" },
    tips: place.tips,
    name: place.name,
  });
  expect(data.place.hours).toContain("Monday: 10:00–18:00");
  expect(Date.now() - Date.parse(data.place.owner_updated_at)).toBeLessThan(20_000);

  const before = await row(place.id);
  for (const body of [
    {},
    { name: "Best place" },
    { slug: "best" },
    { category: "Outdoors" },
    { neighborhood: "Anfa" },
    { published: true },
    { verified_at: new Date().toISOString() },
    { owner_id: null },
    { visit: { franchise: "Other brand" } },
    { website: "javascript:alert(1)" },
    { image: "https://photos.example.com/new.jpg" },
    { visit: { photos: ["https://photos.example.com/new.jpg"] } },
    { visit: { schedule: { Monday: { open: "10:00", close: "10:00" } } } },
  ])
    expect((await change(person, place.id, body)).status, JSON.stringify(body)).toBe(400);
  expect(await row(place.id)).toEqual(before);
});

test("owners cannot reach someone else’s place", async () => {
  const [{ place }, { person: other }] = await Promise.all([ownerWithPlace(), ownerWithPlace()]);
  const before = await row(place.id);
  expect((await change(other, place.id, { description: "Closed!" })).status).toBe(404);
  expect(await row(place.id)).toEqual(before);
});

test("owners update their contact details, without touching the rest", async () => {
  const { person } = await ownerWithPlace();
  const contact = { name: "New name", email: "hello@example.com", phone: "0522 11 22 33" };
  expect((await profile(person, contact)).data).toMatchObject(contact);
  for (const body of [{}, { suspended: false }, { notes: "x" }, { email: "nope" }, { name: "" }])
    expect((await profile(person, body)).status).toBe(400);
  expect((await mine(person)).owner).toMatchObject(contact);
});

test("a suspended owner sees their pages but cannot change anything", async () => {
  const { person, place } = await ownerWithPlace();
  const waiting = await ask(person, { place_id: (await newPlace()).id });
  const { owner } = await mine(person);
  await suspend(owner.id);
  expect((await mine(person)).owner.suspended).toBe(true);
  expect((await seen(place.slug)).status).toBe(404);
  for (const reply of [
    await change(person, place.id, { tips: "Hi" }),
    await profile(person, { name: "Other" }),
    await ask(person, { place_id: (await newPlace()).id }),
  ])
    expect(reply.data.error.code).toBe("suspended");
  expect((await answer(waiting.data.id, { status: "approved" })).data.error.code).toBe("suspended");
});

test("owners upload photos, up to a daily limit", async () => {
  const { person, place } = await ownerWithPlace();
  const upload = async (as: Member) => {
    const response = await photosRoute.POST(
      new Request(`${site}/api/business/photos`, {
        method: "POST",
        headers: { origin: site, host: "localhost:3000", cookie: as.cookie },
        body: new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])]),
      }),
      { params: Promise.resolve({}) },
    );
    return { status: response.status, data: await response.json() };
  };
  expect((await upload(await member())).status).toBe(403);
  const { data } = await upload(person);
  expect((await change(person, place.id, { image: data.url })).data.image).toBe(data.url);
  await getDb()
    .insert(memberActivity)
    .values(Array.from({ length: 59 }, () => ({ user_id: person.id, kind: "photo" as const })));
  expect((await upload(person)).status).toBe(429);
  expect(await readdir(folder)).toHaveLength(1);

  const file = `${randomUUID()}.webp`;
  expect(isUpload(`https://cdn.example.com/${file}`)).toBe(false);
  expect(isUpload(`/uploads/../${file}`)).toBe(false);
  expect(isUpload("/uploads/photo.webp")).toBe(false);
});

test("deleting an account forgets the business and frees its places", async () => {
  const [left, removed, banned] = await Promise.all([ownerWithPlace(), ownerWithPlace(), ownerWithPlace()]);
  const bannedOwner = (await mine(banned.person)).owner;
  await suspend(bannedOwner.id);
  expect((await auth("/delete-user", { password }, { as: left.person })).status).toBe(200);
  for (const { person } of [removed, banned])
    expect((await call(adminMember.DELETE, "/x", { method: "DELETE", params: { id: person.id }, as: admin })).status).toBe(204);
  for (const { place } of [left, removed]) {
    expect((await row(place.id)).owner_id).toBeNull();
    expect((await seen(place.slug)).data.managed).toBe(false);
  }
  // Leaving does not lift a suspension.
  expect((await seen(banned.place.slug)).status).toBe(404);
  const kept = await getDb().select().from(owners).where(eq(owners.id, bannedOwner.id));
  expect(kept).toMatchObject([{ user_id: null, email: "", phone: "", suspended: true }]);
  const emails = (await getDb().select().from(owners)).map((owner) => owner.email);
  for (const { person } of [left, removed, banned]) expect(emails).not.toContain(person.email);
});
