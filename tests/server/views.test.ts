import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import * as businessRoute from "@/app/api/business/route";
import * as cronRoute from "@/app/api/cron/daily/route";
import * as viewRoute from "@/app/api/places/[slug]/view/route";
import { casablancaDate } from "@/lib/deal-schedule";
import { getDb } from "@/server/db/client";
import { placeViews, placeVisitors } from "@/server/db/schema";
import { call, member, newPlace, newVenue, type Member } from "./helpers";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36";
const safari =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/20.0 Mobile/15E148 Safari/604.1";
type Visit = { ip?: string; agent?: string; as?: Member; origin?: string };
const visit = (slug: string, { ip = "203.0.113.7", agent = chrome, as, origin }: Visit = {}) =>
  call(viewRoute.POST, "/x", {
    method: "POST",
    params: { slug },
    as,
    headers: { "x-forwarded-for": ip, "user-agent": agent, ...(origin && { origin }) },
  });
const visitors = async (as: Member) => (await call(businessRoute.GET, "/x", { as })).data.visitors;
const day = (ago: number) => casablancaDate(new Date(Date.now() - ago * 86_400_000));

let venue: Awaited<ReturnType<typeof newVenue>>;
beforeEach(async () => {
  venue = await newVenue();
});

test("each person counts once a day on each page, even twice at the same moment", async () => {
  const { person, place } = venue;
  expect(await visitors(person)).toEqual({});
  const same = await Promise.all([visit(place.slug), visit(place.slug), visit(place.slug)]);
  expect(same.map((reply) => reply.status)).toEqual([204, 204, 204]);
  expect(await visitors(person)).toEqual({ [place.id]: 1 });
  await Promise.all([
    visit(place.slug, { ip: "203.0.113.8" }),
    visit(place.slug, { agent: safari }),
  ]);
  await visit(place.slug, { as: await member(), ip: "203.0.113.9" });
  expect(await visitors(person)).toEqual({ [place.id]: 4 });
});

test("made-up browsers and neighbouring addresses do not make new visitors", async () => {
  const { person, place } = venue;
  for (let i = 0; i < 4; i++) {
    await visit(place.slug, { ip: `2001:db8:1:1::${i + 1}`, agent: `${chrome} Invented/${i}` });
    await visit(place.slug, { ip: "2001:db8:1:1::1", agent: `Invented/${i}` });
  }
  expect(await visitors(person)).toEqual({ [place.id]: 2 });
});

test("the business, administrators, robots and other sites do not count", async () => {
  const { person, place } = venue;
  const admin = await member({ admin: true });
  expect((await visit(place.slug, { as: person })).status).toBe(204);
  expect((await visit(place.slug, { as: admin })).status).toBe(204);
  for (const agent of [
    `${chrome} (compatible; Googlebot/2.1)`,
    chrome.replace("Chrome", "HeadlessChrome"),
  ])
    expect((await visit(place.slug, { agent })).status).toBe(204);
  expect((await visit(place.slug, { ip: "not an address", agent: "Googlebot" })).status).toBe(204);
  expect((await visit(place.slug, { origin: "https://evil.test" })).status).toBe(403);
  expect(await visitors(person)).toEqual({});
  const draft = await newPlace({ published: false });
  expect((await visit(draft.slug)).status).toBe(404);
  expect((await visit("no-such-place")).status).toBe(404);
});

test("a business sees the last 30 days of its own places only", async () => {
  const { person, place } = venue;
  const other = await newVenue();
  await getDb()
    .insert(placeViews)
    .values([
      { place_id: place.id, day: day(0), visitors: 5 },
      { place_id: place.id, day: day(29), visitors: 7 },
      { place_id: place.id, day: day(30), visitors: 100 },
      { place_id: other.place.id, day: day(1), visitors: 3 },
    ]);
  expect(await visitors(person)).toEqual({ [place.id]: 12 });
  expect(await visitors(other.person)).toEqual({ [other.place.id]: 3 });
  expect(await visitors(await member())).toEqual({});
});

test("codes say nothing about people, differ for each page, and are gone the next day", async () => {
  const { person, place } = venue;
  const other = await newVenue();
  await Promise.all([visit(place.slug), visit(other.place.slug)]);
  const codes = async (id: string) =>
    (await getDb().select().from(placeVisitors).where(eq(placeVisitors.place_id, id))).map(
      (row) => row.code,
    );
  const [[here], [there]] = await Promise.all([codes(place.id), codes(other.place.id)]);
  expect(here).toMatch(/^[\w-]{43}$/);
  expect(here).not.toBe(there);

  const clean = () =>
    call(cronRoute.GET, "/x", { headers: { authorization: "Bearer only-for-tests-cron" } });
  // Today's codes are still needed.
  expect((await clean()).status).toBe(200);
  expect(await codes(place.id)).toEqual([here]);
  await getDb()
    .update(placeVisitors)
    .set({ day: day(1) })
    .where(eq(placeVisitors.place_id, place.id));
  await clean();
  expect(await codes(place.id)).toEqual([]);
  expect(await visitors(person)).toEqual({ [place.id]: 1 });
});
