import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";
import * as adminReview from "@/app/api/admin/reviews/[id]/route";
import * as reviewReportsRoute from "@/app/api/admin/reviews/[id]/reports/route";
import * as memberRoute from "@/app/api/admin/members/[id]/route";
import * as membersRoute from "@/app/api/admin/members/route";
import * as resourceRoute from "@/app/api/admin/[resource]/route";
import * as me from "@/app/api/me/route";
import { getDb } from "@/server/db/client";
import { places, reviewReports, users } from "@/server/db/schema";
import { call, member, newPlace, newReview, signIn, type Member } from "./helpers";

let admin: Member;
let visitor: Member;
beforeAll(async () => {
  [admin, visitor] = await Promise.all([member({ admin: true }), member()]);
  await newPlace();
});
type Method = "GET" | "POST" | "PATCH" | "DELETE";
const desk = (
  method: Method,
  resource: string,
  { key = {}, body, as = admin }: { key?: Record<string, string>; body?: unknown; as?: Member | null } = {},
) =>
  call(resourceRoute[method], `/api/admin/${resource}?${new URLSearchParams(key)}`, {
    method,
    params: { resource },
    body,
    as: as ?? undefined,
  });
const draft = () => ({
  slug: `new-${randomUUID()}`,
  name: "New place",
  category: "Culture",
  neighborhood: "Anfa",
});

test("every part of the dashboard refuses members and visitors", async () => {
  const id = randomUUID();
  for (const resource of ["places", "deals", "owners", "categories", "cities", "neighborhoods", "reviews", "reports"])
    for (const method of ["GET", "POST", "PATCH", "DELETE"] as const) {
      const options = { key: { id }, body: method === "GET" || method === "DELETE" ? undefined : {} };
      expect((await desk(method, resource, { ...options, as: visitor })).status).toBe(403);
      expect((await desk(method, resource, { ...options, as: null })).status).toBe(401);
    }
  for (const as of [visitor, undefined]) {
    const status = as ? 403 : 401;
    const target = { params: { id }, as };
    expect((await call(membersRoute.GET, "/api/admin/members", { as })).status).toBe(status);
    expect((await call(memberRoute.PATCH, "/x", { ...target, method: "PATCH", body: { suspended: true } })).status).toBe(status);
    expect((await call(memberRoute.DELETE, "/x", { ...target, method: "DELETE" })).status).toBe(status);
    expect((await call(adminReview.PATCH, "/x", { ...target, method: "PATCH", body: { status: "hidden" } })).status).toBe(status);
  }
});

test("a place is added, changed in part and deleted", async () => {
  const schedule = { Monday: { open: "10:00", close: "18:00" } };
  const created = await desk("POST", "places", {
    body: { ...draft(), price: 60, tips: "Bring socks.", visit: { schedule, parking: { kind: "Free" } } },
  });
  expect(created.status).toBe(200);
  expect(created.data).toMatchObject({ published: false, price: 60, parking: "Free parking" });
  expect(created.data.hours).toContain("Monday: 10:00–18:00");
  const key = { id: created.data.id };
  const shown = await desk("PATCH", "places", { key, body: { published: true } });
  // What was not sent stays as it was.
  expect(shown.data).toEqual({ ...created.data, published: true });
  expect((await desk("DELETE", "places", { key })).status).toBe(204);
  expect((await desk("DELETE", "places", { key })).status).toBe(404);
  expect((await desk("PATCH", "places", { key, body: { published: true } })).status).toBe(404);
});

test("bad place details are refused before they reach the database", async () => {
  const bad = [
    { price: -1 },
    { website: "javascript:alert(1)" },
    { image: "http://example.com/a.jpg" },
    { slug: "Not A Slug" },
    { audience: ["Aliens"] },
    { visit: { bookingUrl: "http://example.com" } },
    { visit: { schedule: { Monday: { open: "25:00", close: "18:00" } } } },
    { visit: { schedule: { Monday: { open: "10:00", close: "10:00" } } } },
    { unknown: true },
  ];
  for (const fields of bad) {
    const reply = await desk("POST", "places", { body: { ...draft(), ...fields } });
    expect(reply.status, JSON.stringify(fields)).toBe(400);
  }
  expect((await desk("PATCH", "places", { key: { id: randomUUID() }, body: {} })).status).toBe(400);
  expect((await desk("POST", "places", { body: { ...draft(), category: "No such" } })).status).toBe(409);
  const { slug } = await newPlace();
  expect((await desk("POST", "places", { body: { ...draft(), slug } })).status).toBe(409);
});

test("renaming a category or city follows through to its places", async () => {
  const place = await newPlace({ category: "Old category", city: "Old city", neighborhood: "R&B / Port" });
  await desk("PATCH", "categories", { key: { name: "Old category" }, body: { name: "New category" } });
  await desk("PATCH", "cities", { key: { name: "Old city" }, body: { name: "New city" } });
  await desk("PATCH", "neighborhoods", {
    key: { city: "New city", name: "R&B / Port" },
    body: { name: "Harbour" },
  });
  const [after] = await getDb().select().from(places).where(eq(places.id, place.id));
  expect(after).toMatchObject({ category: "New category", city: "New city", neighborhood: "Harbour" });
  expect((await desk("DELETE", "categories", { key: { name: "New category" } })).status).toBe(409);
  const all = await desk("GET", "categories");
  expect(all.data).toContainEqual({ name: "New category" });
});

test("two cities can have the same neighborhood name", async () => {
  for (const city of ["Rabat", "Fes"]) {
    await desk("POST", "cities", { body: { name: city } });
    expect((await desk("POST", "neighborhoods", { body: { city, name: "Center" } })).status).toBe(200);
  }
  expect((await desk("POST", "neighborhoods", { body: { city: "Fes", name: "Center" } })).status).toBe(409);
  await desk("DELETE", "neighborhoods", { key: { city: "Fes", name: "Center" } });
  const { data } = await desk("GET", "neighborhoods");
  expect(data.filter((area: { name: string }) => area.name === "Center")).toEqual([{ city: "Rabat", name: "Center" }]);
});

test("deals and owners are checked too", async () => {
  const place = await newPlace();
  const deal = { place_id: place.id, title: "Two for one", expires_at: "2099-01-01" };
  const created = await desk("POST", "deals", { body: { ...deal, weekdays: [1, 7] } });
  expect(created.data).toMatchObject({ weekdays: [1, 7], starts_on: null });
  expect((await desk("POST", "deals", { body: { ...deal, starts_on: "2099-02-01" } })).status).toBe(400);
  expect((await desk("POST", "deals", { body: { ...deal, weekdays: [] } })).status).toBe(400);
  const owner = await desk("POST", "owners", { body: { name: "Bowling SARL" } });
  await desk("PATCH", "places", { key: { id: place.id }, body: { owner_id: owner.data.id } });
  expect((await desk("DELETE", "owners", { key: { id: owner.data.id } })).status).toBe(409);
});

test("unknown pages and changes to members’ reviews are not offered", async () => {
  expect((await desk("GET", "users")).status).toBe(404);
  expect((await desk("GET", "constructor")).status).toBe(404);
  expect((await desk("POST", "reviews", { body: {} })).status).toBe(405);
  expect((await desk("GET", "reviews")).status).toBe(200);
});

test("approving or hiding a review settles its reports", async () => {
  const review = await newReview(await newPlace(), visitor);
  await getDb().insert(reviewReports).values({ review_id: review.id, user_id: admin.id, reason: "spam" });
  const moderate = (status: string, id = review.id) =>
    call(adminReview.PATCH, `/api/admin/reviews/${id}`, {
      method: "PATCH",
      params: { id },
      as: admin,
      body: { status },
    });
  const reports = async () =>
    (await desk("GET", "reports")).data.filter((r: { review_id: string }) => r.review_id === review.id);
  await moderate("published");
  expect(await reports()).toHaveLength(1);
  const dismiss = (as: Member) =>
    call(reviewReportsRoute.DELETE, "/x", { method: "DELETE", params: { id: review.id }, as });
  expect((await dismiss(visitor)).status).toBe(403);
  expect(await reports()).toHaveLength(1);
  expect((await dismiss(admin)).status).toBe(204);
  expect(await reports()).toEqual([]);
  await getDb().insert(reviewReports).values({ review_id: review.id, user_id: admin.id, reason: "spam" });
  expect((await moderate("hidden")).data.status).toBe("hidden");
  expect(await reports()).toEqual([]);
  expect((await moderate("approved")).status).toBe(400);
  expect((await moderate("hidden", randomUUID())).status).toBe(404);
});

test("administrators find, suspend and delete members, but not each other", async () => {
  const [target, colleague] = await Promise.all([member(), member({ admin: true })]);
  await newReview(await newPlace(), target);
  const find = async (filters: Record<string, string>) =>
    (await call(membersRoute.GET, `/api/admin/members?${new URLSearchParams(filters)}`, { as: admin })).data;
  const act = (method: "PATCH" | "DELETE", id: string, body?: unknown) =>
    call(memberRoute[method], `/api/admin/members/${id}`, { method, params: { id }, as: admin, body });

  const search = target.email.toUpperCase();
  expect(await find({ search })).toMatchObject({
    total: 1,
    items: [{ id: target.id, suspended: false, protected: false, review_count: 1 }],
  });
  expect((await act("PATCH", target.id, { suspended: true })).status).toBe(204);
  expect((await call(me.GET, "/api/me", { as: target })).data.user).toBeNull();
  expect((await find({ search, state: "suspended" })).total).toBe(1);
  expect((await find({ search, state: "active" })).total).toBe(0);
  await act("PATCH", target.id, { suspended: false });
  expect((await signIn(target.email)).status).toBe(200);

  expect((await act("PATCH", colleague.id, { suspended: true })).status).toBe(403);
  expect((await act("DELETE", colleague.id)).status).toBe(403);
  expect((await act("DELETE", target.id)).status).toBe(204);
  expect((await act("DELETE", target.id)).status).toBe(404);
  expect(await getDb().select().from(users).where(eq(users.id, target.id))).toEqual([]);
});
