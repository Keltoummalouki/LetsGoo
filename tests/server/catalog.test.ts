import { expect, test } from "vitest";
import * as candidatesRoute from "@/app/api/candidates/route";
import * as cardsRoute from "@/app/api/cards/route";
import * as dealsRoute from "@/app/api/deals/route";
import * as facetsRoute from "@/app/api/facets/route";
import * as healthRoute from "@/app/api/health/route";
import * as placesRoute from "@/app/api/places/route";
import * as placeRoute from "@/app/api/places/[slug]/route";
import * as reviewsRoute from "@/app/api/reviews/route";
import { casablancaDate } from "@/lib/deal-schedule";
import { getDb } from "@/server/db/client";
import { deals, owners } from "@/server/db/schema";
import { call, member, newPlace, newReview } from "./helpers";

const search = async (filters: Record<string, string>) =>
  call(placesRoute.GET, `/api/places?${new URLSearchParams(filters)}`);
const names = async (filters: Record<string, string>) =>
  (await search(filters)).data.items.map((place: { name: string }) => place.name);
const open = (slug: string) =>
  call(placeRoute.GET, `/api/places/${slug}`, { params: { slug } });

test("drafts and places of suspended owners stay hidden everywhere", async () => {
  const [owner] = await getDb().insert(owners).values({ name: "Owner", suspended: true }).returning();
  const [draft, suspended, shown, author] = await Promise.all([
    newPlace({ city: "Hidden", published: false }),
    newPlace({ city: "Hidden", owner_id: owner.id }),
    newPlace({ city: "Hidden" }),
    member(),
  ]);
  await newReview(suspended, author);
  await getDb().insert(deals).values({ place_id: suspended.id, title: "Hidden offer", expires_at: "2099-12-31" });

  expect(await names({ city: "Hidden" })).toEqual([shown.name]);
  const ids = [draft.id, suspended.id, shown.id].join();
  const cards = await call(cardsRoute.GET, `/api/cards?ids=${ids}`);
  expect(cards.data.map((card: { id: string }) => card.id)).toEqual([shown.id]);
  expect((await open(draft.slug)).status).toBe(404);
  expect((await open(suspended.slug)).status).toBe(404);
  const reviews = await call(reviewsRoute.GET, `/api/reviews?place=${suspended.id}`);
  expect(reviews.data.items).toEqual([]);
  const offers = await call(dealsRoute.GET, "/api/deals");
  expect(offers.data.map(({ deal }: { deal: { title: string } }) => deal.title)).not.toContain("Hidden offer");
  const candidates = await call(candidatesRoute.GET, "/api/candidates");
  const known = candidates.data.map((place: { id: string }) => place.id);
  expect(known).toContain(shown.id);
  expect(known).not.toContain(draft.id);
  const facets = await call(facetsRoute.GET, "/api/facets");
  expect(facets.data).toContainEqual({ city: "Hidden", neighborhood: "Anfa", category: "Culture", places: 1 });
});

test("search ignores accents and capitals, and takes symbols literally", async () => {
  await newPlace({ name: "Café de l’Œuvre", city: "Words" });
  await newPlace({ name: "100% Bowling_club", city: "Words" });
  expect(await names({ city: "Words", q: "CAFE oeuvre" })).toEqual(["Café de l’Œuvre"]);
  expect(await names({ city: "Words", q: "100%" })).toEqual(["100% Bowling_club"]);
  expect(await names({ city: "Words", q: "%" })).toEqual(["100% Bowling_club"]);
  expect(await names({ city: "Words", q: "a_é" })).toEqual([]);
  expect(await names({ city: "Words", q: "' or 1=1 --" })).toEqual([]);
});

test("every filter narrows the results", async () => {
  const base = { city: "Filters", neighborhood: "Port", audience: ["Solo"] };
  await newPlace({ ...base, name: "Free park", price: 0, outdoor: true, category: "Outdoors" });
  await newPlace({ ...base, name: "Family fun", price: 90, kid_friendly: true, audience: ["Family"] });
  await newPlace({ ...base, name: "Unknown price", price: null, neighborhood: "Centre" });
  const only = (filters: Record<string, string>) => names({ city: "Filters", ...filters });
  expect(await only({})).toEqual(["Family fun", "Free park", "Unknown price"]);
  expect(await only({ entry: "free" })).toEqual(["Free park"]);
  expect(await only({ entry: "paid" })).toEqual(["Family fun"]);
  expect(await only({ budget: "50" })).toEqual(["Free park"]);
  expect(await only({ area: "Centre" })).toEqual(["Unknown price"]);
  expect(await only({ category: "Outdoors" })).toEqual(["Free park"]);
  expect(await only({ setting: "outdoor" })).toEqual(["Free park"]);
  expect(await only({ setting: "indoor" })).toEqual(["Family fun", "Unknown price"]);
  expect(await only({ kids: "yes" })).toEqual(["Family fun"]);
  expect(await only({ group: "Family" })).toEqual(["Family fun"]);
  expect(await only({ together: "true" })).toEqual(["Family fun"]);
  expect(await only({ sort: "price" })).toEqual(["Free park", "Family fun", "Unknown price"]);
});

test("popular places come first, and only published reviews count", async () => {
  const [liked, waiting, a, b] = await Promise.all([
    newPlace({ city: "Popular", name: "Z liked" }),
    newPlace({ city: "Popular", name: "A waiting" }),
    member(),
    member(),
  ]);
  await newReview(liked, a, { rating: 5 });
  await newReview(liked, b, { rating: 4 });
  await newReview(waiting, a, { rating: 5, status: "pending" });
  const { data } = await search({ city: "Popular", sort: "popular" });
  expect(data.items).toMatchObject([
    { name: "Z liked", review_count: 2, rating: 4.5 },
    { name: "A waiting", review_count: 0, rating: null },
  ]);
  expect(await names({ city: "Popular", rating: "4" })).toEqual(["Z liked"]);
});

test("names sort as people expect, and pages past the end show the last one", async () => {
  for (const name of ["Zoo", "École", "atelier", "Eden"]) await newPlace({ city: "Pages", name });
  expect(await names({ city: "Pages" })).toEqual(["atelier", "École", "Eden", "Zoo"]);
  const last = await search({ city: "Pages", size: "3", page: "99" });
  expect(last.data).toMatchObject({ total: 4, page: 2, pages: 2, start: 3 });
  expect(last.data.items).toHaveLength(1);
  expect((await search({ city: "Nowhere" })).data).toMatchObject({ items: [], total: 0, pages: 1 });
});

test("impossible filters are refused with a reason", async () => {
  const reply = await search({ budget: "lots", page: "0" });
  expect(reply.status).toBe(400);
  expect(Object.keys(reply.data.error.fields).sort()).toEqual(["budget", "page"]);
  expect((await call(cardsRoute.GET, "/api/cards?ids=nope")).status).toBe(400);
  expect((await call(cardsRoute.GET, "/api/cards")).data).toEqual([]);
});

test("a place page has its details, offers and branches, but not its owner", async () => {
  const [owner] = await getDb().insert(owners).values({ name: "Private person" }).returning();
  const place = await newPlace({ owner_id: owner.id, visit: { franchise: " Bowl King " } });
  const branch = await newPlace({ visit: { franchise: "bowl king" } });
  const today = casablancaDate();
  const isoDay = ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const offer = { place_id: place.id, expires_at: "2099-12-31" };
  await getDb().insert(deals).values([
    { ...offer, title: "Now" },
    { ...offer, title: "Today", weekdays: [isoDay], expires_at: today },
    { ...offer, title: "Another day", weekdays: [(isoDay % 7) + 1] },
    { ...offer, title: "Later", starts_on: "2099-01-01" },
    { ...offer, title: "Over", expires_at: "2020-01-01" },
  ]);
  const { status, data } = await open(place.slug);
  expect(status).toBe(200);
  expect(data.place.name).toBe(place.name);
  expect(data.place).not.toHaveProperty("owner_id");
  expect(data.deals.map((deal: { title: string }) => deal.title)).toEqual(["Today", "Now"]);
  expect(data.branches.map((card: { id: string }) => card.id)).toEqual([branch.id]);
  expect((await open("no-such-place")).status).toBe(404);
});

test("public reviews come in pages and never say which account wrote them", async () => {
  const place = await newPlace();
  const authors = await Promise.all(Array.from({ length: 11 }, () => member()));
  for (const author of authors) await newReview(place, author);
  const page = (offset: number) =>
    call(reviewsRoute.GET, `/api/reviews?place=${place.id}&offset=${offset}`);
  const first = await page(0);
  expect(first.data.items).toHaveLength(10);
  expect(first.data.more).toBe(true);
  expect(first.data.items[0]).not.toHaveProperty("user_id");
  expect((await page(10)).data).toMatchObject({ items: [{}], more: false });
});

test("the health check asks the database", async () => {
  expect((await call(healthRoute.GET, "/api/health")).data).toEqual({ ok: true });
});
