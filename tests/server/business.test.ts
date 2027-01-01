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
import * as searchRoute from "@/app/api/places/route";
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

const details = { business_name: "Bowling SARL", phone: "+212522000000", proof: "I am the manager." };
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
const photo = () => `/uploads/${randomUUID()}.webp`;
// What a new business sends once its profile is complete.
const newProfile = async (fields: object = {}) => ({
  ...(await newArea()),
  name: `Studio ${randomUUID().slice(0, 8)}`,
  price: 80,
  outdoor: false,
  kid_friendly: true,
  image: photo(),
  visit: { schedule: { Monday: { open: "10:00", close: "18:00" } }, parking: { kind: "Free" } },
  ...fields,
});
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
  expect(await mine(visitor)).toEqual({ owner: null, places: [], visitors: {}, requests: [] });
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
    requests: [{ name: place.name, slug: place.slug, proposal: null, status: "pending" }],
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

test("a confirmed profile is online and in search at once, with everything in it", async () => {
  const person = await member();
  const extra = photo();
  const proposal = await newProfile({ phone: "+212522112233" });
  const visit = {
    ...proposal.visit,
    photos: [extra],
    email: "hello@studio.test",
    social: { instagram: "@studio", tiktok: "", facebook: "facebook.com/studio" },
    entry: ["Tickets", "Bracelet"],
    facilities: ["Wi-Fi", "Toilets"],
  };
  const asked = await ask(person, { proposal: { ...proposal, visit }, proof: undefined });
  expect(asked.status).toBe(200);
  const found = async () =>
    (await call(searchRoute.GET, `/api/places?q=${encodeURIComponent(proposal.name)}`)).data.items;
  // Not confirmed yet, so nobody else sees it.
  expect(await found()).toEqual([]);
  expect(await mine(person)).toMatchObject({
    owner: null,
    places: [],
    requests: [{ status: "pending", slug: null, proposal: { name: proposal.name } }],
  });
  const listed = await call(resourceRoute.GET, "/x", { params: { resource: "requests" }, as: admin });
  expect(listed.data).toContainEqual(
    expect.objectContaining({
      id: asked.data.id,
      proof: "",
      proposal: expect.objectContaining({ image: proposal.image, parking: "Free parking" }),
    }),
  );

  expect((await answer(asked.data.id, { status: "approved" })).status).toBe(200);
  expect(await found()).toMatchObject([{ name: proposal.name }]);
  const [{ slug }] = (await mine(person)).places;
  const { place, managed } = (await seen(slug)).data;
  expect(managed).toBe(true);
  expect(place).toMatchObject({
    ...proposal,
    published: true,
    parking: "Free parking",
    hours: expect.stringContaining("Monday: 10:00–18:00"),
    visit: {
      photos: [extra],
      email: "hello@studio.test",
      social: {
        instagram: "https://www.instagram.com/studio",
        facebook: "https://facebook.com/studio",
      },
      entry: ["Tickets", "Bracelet"],
      facilities: ["Wi-Fi", "Toilets"],
    },
  });
  expect(Date.now() - Date.parse(place.verified_at)).toBeLessThan(20_000);
});

test("a request from before the profile existed becomes a draft, not an empty page", async () => {
  const person = await member();
  const { data } = await ask(person, { proposal: await newProfile() });
  const old = { ...(await newArea()), name: `Old ${randomUUID().slice(0, 8)}` };
  await getDb().update(placeRequests).set({ proposal: old }).where(eq(placeRequests.id, data.id));
  expect((await answer(data.id, { status: "approved" })).status).toBe(200);
  const [place] = (await mine(person)).places;
  expect(place).toMatchObject({ name: old.name, published: false, verified_at: null });
  expect((await seen(place.slug)).status).toBe(404);
});

test("a refused profile stays hidden, and comes back to be corrected", async () => {
  const person = await member();
  const proposal = await newProfile();
  const { data } = await ask(person, { proposal });
  expect((await answer(data.id, { status: "refused", answer: "Add your address." })).status).toBe(200);
  expect(await mine(person)).toMatchObject({
    owner: null,
    places: [],
    requests: [{ status: "refused", answer: "Add your address.", proposal }],
  });
  const added = await getDb().select().from(places).where(eq(places.name, proposal.name));
  expect(added).toEqual([]);
});

test("new pages get a link of their own, whatever their name", async () => {
  const person = await member();
  const name = `Café ${randomUUID().slice(0, 8)}`;
  const slug = name.toLowerCase().replace("café ", "cafe-");
  await newPlace({ slug });
  for (const fields of [{ name }, { name: "مقهى" }]) {
    const { data } = await ask(person, { proposal: await newProfile(fields) });
    expect((await answer(data.id, { status: "approved" })).status).toBe(200);
  }
  // The link was taken, and Arabic leaves no letters for one.
  const links = (await mine(person)).places.map((place: { slug: string }) => place.slug);
  expect(links).toHaveLength(2);
  expect(links).toContainEqual(expect.stringMatching(`^${slug}-[0-9a-f]{8}$`));
  expect(links).toContainEqual(expect.stringMatching(/^place-[0-9a-f]{8}$/));
});

test("requests that make no sense are refused", async () => {
  const [person, place, draft] = await Promise.all([member(), newPlace(), newPlace({ published: false })]);
  const area = await newArea();
  const proposal = await newProfile(area);
  const { visit } = proposal;
  for (const body of [
    {},
    { place_id: place.id, proposal },
    { place_id: place.id, phone: "call me" },
    { place_id: place.id, proof: "Trust me" },
    { place_id: place.id, status: "approved" },
    { proposal: { ...proposal, category: "No such" } },
    { proposal: { ...proposal, neighborhood: "No such" } },
    // An unfinished profile would become an unfinished page.
    { proposal: { ...area, name: "A place" } },
    { proposal: { ...proposal, price: null } },
    { proposal: { ...proposal, image: "" } },
    { proposal: { ...proposal, visit: { ...visit, schedule: {} } } },
    { proposal: { ...proposal, visit: { schedule: visit.schedule } } },
    { proposal: { ...proposal, visit: { ...visit, schedule: { Monday: { open: "10:00", close: "10:00" } } } } },
    { proposal: { ...proposal, visit: { ...visit, facilities: ["Helipad"] } } },
    { proposal: { ...proposal, visit: { ...visit, social: { instagram: "https://evil.test/x" } } } },
    { proposal: { ...proposal, visit: { ...visit, franchise: "Big Brand" } } },
    // Our team must see the photo that visitors will see.
    { proposal: { ...proposal, image: "https://photos.example.com/a.jpg" } },
    { proposal: { ...proposal, visit: { ...visit, photos: ["https://photos.example.com/a.jpg"] } } },
    // Only an administrator decides these.
    { proposal: { ...proposal, published: true } },
    { proposal: { ...proposal, owner_id: randomUUID() } },
  ])
    expect((await ask(person, body)).status, JSON.stringify(body)).toBe(400);
  expect((await ask(person, { place_id: draft.id })).status).toBe(404);
  const { data } = await call(choicesRoute.GET, "/x", { as: person });
  expect(data.categories).toContain(area.category);
  expect(data.areas).toContainEqual({ city: area.city, name: area.neighborhood });
});

test("a proposal whose category is gone waits instead of failing silently", async () => {
  const person = await member();
  const { data } = await ask(person, { proposal: await newProfile() });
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
    { phone: "call me" },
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
  const contact = { name: "New name", email: "hello@example.com", phone: "+33123456789" };
  const typed = { ...contact, phone: "+33 1 23 45 67 89" };
  expect((await profile(person, typed)).data).toMatchObject(contact);
  for (const body of [{}, { suspended: false }, { notes: "x" }, { email: "nope" }, { name: "" }, { phone: "" }, { phone: "12345678" }])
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

test("people upload photos, up to a daily limit that is lower before they are confirmed", async () => {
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
  const spend = (as: Member, photos: number) =>
    getDb()
      .insert(memberActivity)
      .values(Array.from({ length: photos }, () => ({ user_id: as.id, kind: "photo" as const })));
  const newcomer = await member();
  await spend(newcomer, 24);
  // Two at the same moment cannot both take the last one.
  const last = await Promise.all([upload(newcomer), upload(newcomer)]);
  expect(last.map((reply) => reply.status).sort()).toEqual([200, 429]);
  const { data } = await upload(person);
  expect((await change(person, place.id, { image: data.url })).data.image).toBe(data.url);
  await spend(person, 59);
  expect((await upload(person)).status).toBe(429);
  expect(await readdir(folder)).toHaveLength(2);
  const banned = await ownerWithPlace();
  await suspend((await mine(banned.person)).owner.id);
  expect((await upload(banned.person)).data.error.code).toBe("suspended");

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
