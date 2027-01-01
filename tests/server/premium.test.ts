import { eq } from "drizzle-orm";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import * as resourceRoute from "@/app/api/admin/[resource]/route";
import * as premiumRoute from "@/app/api/admin/owners/[id]/premium/route";
import * as businessRoute from "@/app/api/business/route";
import * as cronRoute from "@/app/api/cron/daily/route";
import * as placesRoute from "@/app/api/places/route";
import * as placeRoute from "@/app/api/places/[slug]/route";
import { casablancaDate } from "@/lib/deal-schedule";
import { getDb } from "@/server/db/client";
import { owners, users } from "@/server/db/schema";
import * as email from "@/server/email";
import { call, member, newPlace, newVenue, type Member } from "./helpers";

let admin: Member;
beforeAll(async () => {
  admin = await member({ admin: true });
});
const setPremium = (id: string, until: unknown, paid: unknown, as: Member | undefined = admin) =>
  call(premiumRoute.PUT, "/x", { method: "PUT", params: { id }, as, body: { until, paid } });
const history = (id: string, as: Member | undefined = admin) =>
  call(premiumRoute.GET, "/x", { params: { id }, as });
const ownDetails = async (as: Member) =>
  (await call(businessRoute.GET, "/api/business", { as })).data.owner;
const inDays = (days: number) => casablancaDate(new Date(Date.now() + days * 86_400_000));
const yesterday = () => inDays(-1);
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("only an administrator switches premium on, and the history says who and how much", async () => {
  const { person, owner } = await newVenue();
  for (const reply of [
    await setPremium(owner.id, "2099-03-01", 500, person),
    await history(owner.id, person),
  ])
    expect(reply.status).toBe(403);
  const signedOut = await call(premiumRoute.GET, "/x", { params: { id: owner.id } });
  expect(signedOut.status).toBe(401);
  expect((await ownDetails(person)).premium_until).toBeNull();
  expect((await history(owner.id)).data).toEqual([]);

  const other = await member({ admin: true });
  expect((await setPremium(owner.id, "2099-03-01", 499.5)).data).toEqual({
    premium_until: "2099-03-01",
  });
  expect((await ownDetails(person)).premium_until).toBe("2099-03-01");
  expect((await setPremium(owner.id, casablancaDate(), 0, other)).status).toBe(200);
  expect((await setPremium(owner.id, null, null)).data).toEqual({ premium_until: null });
  expect((await history(owner.id)).data).toMatchObject([
    { until: null, paid: null, changed_by: admin.email },
    { until: casablancaDate(), paid: 0, changed_by: other.email },
    { until: "2099-03-01", paid: 499.5, changed_by: admin.email },
  ]);
  // The history outlives the administrator who made it.
  await getDb().delete(users).where(eq(users.id, other.id));
  expect((await history(owner.id)).data[1]).toMatchObject({ paid: 0, changed_by: null });
});

test("premium cannot change without a complete record", async () => {
  const { person, owner } = await newVenue();
  for (const [until, paid] of [
    [yesterday(), 500],
    ["2099-02-30", 500],
    ["soon", 500],
    ["2099-03-01", null],
    ["2099-03-01", -1],
    ["2099-03-01", "500"],
    [null, 500],
    [undefined, undefined],
  ])
    expect((await setPremium(owner.id, until, paid)).status, `${until} ${paid}`).toBe(400);
  // The older ways to change an owner do not reach it.
  const body = { premium_until: "2099-03-01" };
  const byList = await call(resourceRoute.PATCH, `/x?id=${owner.id}`, {
    method: "PATCH",
    params: { resource: "owners" },
    as: admin,
    body,
  });
  expect(byList.status).toBe(400);
  expect(
    (await call(businessRoute.PATCH, "/x", { method: "PATCH", as: person, body })).status,
  ).toBe(400);
  expect((await setPremium(crypto.randomUUID(), "2099-03-01", 500)).status).toBe(404);
  expect((await history(owner.id)).data).toEqual([]);
});

test("two administrators at once leave a history that ends with what the owner has", async () => {
  const { person, owner } = await newVenue();
  await Promise.all([
    setPremium(owner.id, "2099-03-01", 500),
    setPremium(owner.id, "2099-06-01", 900),
  ]);
  const { data } = await history(owner.id);
  expect(data).toHaveLength(2);
  expect(data[0].until).toBe((await ownDetails(person)).premium_until);
  // Switching it off twice happens once.
  await Promise.all([setPremium(owner.id, null, null), setPremium(owner.id, null, null)]);
  expect((await history(owner.id)).data).toHaveLength(3);
});

test("premium places come first in the recommended order only, until their last day", async () => {
  const base = { city: "Premium" };
  await newPlace({ ...base, name: "A cheap", price: 10 });
  const { owner, place } = await newVenue({ ...base, name: "Z premium", price: 90 });
  const names = async (filters: object = {}) =>
    (
      await call(placesRoute.GET, `/api/places?${new URLSearchParams({ ...base, ...filters })}`)
    ).data.items.map(
      (card: { name: string; premium: boolean }) => card.name + (card.premium ? " *" : ""),
    );
  expect(await names()).toEqual(["A cheap", "Z premium"]);
  await setPremium(owner.id, casablancaDate(), 500);
  expect(await names()).toEqual(["Z premium *", "A cheap"]);
  for (const sort of ["price", "name", "popular"])
    expect(await names({ sort }), sort).toEqual(["A cheap", "Z premium *"]);
  // Paying does not get a place past a filter.
  expect(await names({ budget: "50" })).toEqual(["A cheap"]);
  const page = await call(placeRoute.GET, "/x", { params: { slug: place.slug } });
  expect(page.data.premium).toBe(true);
  expect(JSON.stringify(page.data)).not.toMatch(/premium_until|reminded|paid/);

  const set = (values: object) => getDb().update(owners).set(values).where(eq(owners.id, owner.id));
  await set({ premium_until: yesterday() });
  expect(await names()).toEqual(["A cheap", "Z premium"]);
  await set({ premium_until: "2099-01-01", suspended: true });
  expect(await names()).toEqual(["A cheap"]);
});

test("premium places take turns at the top, and keep their order for the day", async () => {
  const base = { city: "Turns" };
  await newPlace({ ...base, name: "0 Not premium" });
  for (const name of ["A", "B", "C"]) {
    const { owner } = await newVenue({ ...base, name });
    await setPremium(owner.id, "2099-01-01", 500);
  }
  const names = async (filters: object = {}) =>
    (
      await call(placesRoute.GET, `/api/places?${new URLSearchParams({ ...base, ...filters })}`)
    ).data.items.map((card: { name: string }) => card.name);
  vi.useFakeTimers({ toFake: ["Date"] });
  const first = new Set<string>();
  for (let day = 1; day <= 40; day++) {
    vi.setSystemTime(Date.UTC(2027, 2, day, 12));
    const order = await names();
    expect(order[3]).toBe("0 Not premium");
    first.add(order[0]);
  }
  expect([...first].sort()).toEqual(["A", "B", "C"]);
  const pages = await Promise.all(["1", "2", "3", "4"].map((page) => names({ size: "1", page })));
  expect(pages.flat()).toEqual(await names());
});

const remind = (authorization: string | null = "Bearer only-for-tests-cron") =>
  call(cronRoute.GET, "/x", { headers: { authorization } });
// Everyone reminded here, whichever test they belong to.
const inbox = () => vi.spyOn(email, "sendEmail").mockResolvedValue();
const sentTo = (send: ReturnType<typeof inbox>, to: string) =>
  send.mock.calls.filter(([address]) => address === to).map(([, message]) => message);

test("only the scheduler can start the reminders", async () => {
  const send = inbox();
  for (const wrong of [
    null,
    "",
    "Bearer ",
    "Bearer undefined",
    "only-for-tests-cron",
    "Bearer only-for-tests-crom",
  ])
    expect((await remind(wrong)).status, String(wrong)).toBe(401);
  const asAdmin = await call(cronRoute.GET, "/x", { as: admin });
  expect(asAdmin.status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});

test("a business is reminded once in its last week, and again after it renews", async () => {
  const [soon, today, later, banned] = await Promise.all([
    newVenue(),
    newVenue(),
    newVenue(),
    newVenue(),
  ]);
  await Promise.all([
    setPremium(soon.owner.id, inDays(7), 500),
    setPremium(today.owner.id, inDays(0), 500),
    setPremium(later.owner.id, inDays(8), 500),
    setPremium(banned.owner.id, inDays(3), 500),
  ]);
  await getDb().update(owners).set({ suspended: true }).where(eq(owners.id, banned.owner.id));
  // Someone who left their contact email empty is reached through their account.
  await getDb().update(owners).set({ email: "" }).where(eq(owners.id, today.owner.id));
  const send = inbox();
  // Two runs at the same moment write only once.
  await Promise.all([remind(), remind()]);
  expect(sentTo(send, soon.person.email)).toMatchObject([
    {
      subject: expect.stringContaining("Your premium ends on"),
      text: expect.stringContaining("Bowling SARL"),
    },
  ]);
  expect(sentTo(send, today.person.email)).toHaveLength(1);
  expect(sentTo(send, later.person.email)).toHaveLength(0);
  expect(sentTo(send, banned.person.email)).toHaveLength(0);
  expect((await remind()).data).toEqual({ sent: 0, failed: 0 });

  await setPremium(soon.owner.id, inDays(6), 500);
  await remind();
  expect(sentTo(send, soon.person.email)).toHaveLength(2);
});

test("a reminder that fails is tried again, and does not stop the others", async () => {
  const venues = await Promise.all([newVenue(), newVenue()]);
  for (const { owner } of venues) await setPremium(owner.id, inDays(5), 500);
  const send = inbox();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  send.mockRejectedValueOnce(new Error("The email service answered 500."));
  expect((await remind()).data).toEqual({ sent: 1, failed: 1 });
  // Logs never hold an address.
  expect(JSON.stringify(log.mock.calls)).not.toContain("@");
  expect((await remind()).data).toEqual({ sent: 1, failed: 0 });
  for (const { person } of venues) expect(sentTo(send, person.email).length).toBeGreaterThan(0);
});
