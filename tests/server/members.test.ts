import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import * as favorite from "@/app/api/me/favorites/[placeId]/route";
import * as me from "@/app/api/me/route";
import * as myReviews from "@/app/api/me/reviews/route";
import * as reviewRoute from "@/app/api/reviews/[id]/route";
import * as reportRoute from "@/app/api/reviews/[id]/report/route";
import * as reviewsRoute from "@/app/api/reviews/route";
import { getDb } from "@/server/db/client";
import { reviewReports, reviews } from "@/server/db/schema";
import { call, member, newPlace, newReview, type Member } from "./helpers";

const body = "A calm afternoon, worth the trip.";
const save = (method: "PUT" | "DELETE", placeId: string, as?: Member) =>
  call(favorite[method], `/api/me/favorites/${placeId}`, { method, params: { placeId }, as });
const write = (place: { id: string }, as?: Member, more = {}) =>
  call(reviewsRoute.POST, "/api/reviews", {
    method: "POST",
    as,
    body: { place_id: place.id, rating: 5, body, ...more },
  });
const change = (id: string, as: Member, values: object) =>
  call(reviewRoute.PATCH, `/api/reviews/${id}`, { method: "PATCH", params: { id }, as, body: values });
const remove = (id: string, as?: Member) =>
  call(reviewRoute.DELETE, `/api/reviews/${id}`, { method: "DELETE", params: { id }, as });
const report = (id: string, as?: Member, reason = "spam") =>
  call(reportRoute.POST, `/api/reviews/${id}/report`, {
    method: "POST",
    params: { id },
    as,
    body: { reason },
  });

test("members save and unsave places, each their own", async () => {
  const [place, draft, reader, other] = await Promise.all([
    newPlace(),
    newPlace({ published: false }),
    member(),
    member(),
  ]);
  expect((await save("PUT", place.id)).status).toBe(401);
  expect((await save("PUT", place.id, reader)).status).toBe(204);
  expect((await save("PUT", place.id, reader)).status).toBe(204);
  expect((await save("PUT", draft.id, reader)).status).toBe(404);
  expect((await save("PUT", "not-an-id", reader)).status).toBe(400);
  await save("DELETE", place.id, other);
  const mine = () => call(me.GET, "/api/me", { as: reader });
  expect((await mine()).data).toMatchObject({ user: { email: reader.email }, saved: [place.id] });
  await save("DELETE", place.id, reader);
  expect((await mine()).data.saved).toEqual([]);
  const { user } = (await mine()).data;
  expect(user).toMatchObject({ admin: false, providers: ["credential"], terms_version: null });
  expect((await call(me.GET, "/api/me")).data).toEqual({ user: null, saved: [] });
});

test("a review waits for approval, and its author cannot skip that", async () => {
  const [place, author] = await Promise.all([newPlace(), member()]);
  expect((await write(place)).status).toBe(401);
  expect((await write(place, author, { status: "published" })).status).toBe(400);
  expect((await write(place, author, { user_id: author.id })).status).toBe(400);
  expect((await write(place, author, { body: "Too short" })).status).toBe(400);
  expect((await write(place, author, { rating: 6 })).status).toBe(400);
  const { status, data: review } = await write(place, author, { display_name: "  " });
  expect(status).toBe(200);
  expect(review).toMatchObject({ status: "pending", display_name: null });
  expect((await write(place, author)).status).toBe(409);
  const own = await call(myReviews.GET, `/api/me/reviews?place=${place.id}`, { as: author });
  expect(own.data).toMatchObject([{ review: { id: review.id }, place: { name: place.name } }]);
});

test("changing a review sends it back for approval, sending the same text does not", async () => {
  const [place, author, other] = await Promise.all([newPlace(), member(), member()]);
  const review = await newReview(place, author, { body, rating: 5 });
  const same = await change(review.id, author, { rating: 5, body });
  expect(same.data.status).toBe("published");
  expect((await change(review.id, other, { rating: 1, body })).status).toBe(404);
  const changed = await change(review.id, author, { rating: 2, body });
  expect(changed.data).toMatchObject({ status: "pending", rating: 2 });
});

test("only the author or an administrator removes a review", async () => {
  const [place, author, other, admin] = await Promise.all([
    newPlace(),
    member(),
    member(),
    member({ admin: true }),
  ]);
  const first = await newReview(place, author);
  expect((await remove(first.id)).status).toBe(401);
  expect((await remove(first.id, other)).status).toBe(404);
  expect((await remove(first.id, author)).status).toBe(204);
  const second = await newReview(place, author);
  expect((await remove(second.id, admin)).status).toBe(204);
});

test("ten reviews a day is the limit, even when deleting them or sending them together", async () => {
  const [author, ...places] = await Promise.all([
    member(),
    ...Array.from({ length: 14 }, () => newPlace()),
  ]);
  const first = await write(places[0], author);
  await remove(first.data.id, author);
  const answers = await Promise.all(places.slice(1).map((place) => write(place, author)));
  const statuses = answers.map((answer) => answer.status);
  expect(statuses.filter((status) => status === 200)).toHaveLength(9);
  expect(statuses.filter((status) => status === 429)).toHaveLength(4);
  const kept = await getDb().select().from(reviews).where(eq(reviews.user_id, author.id));
  expect(kept).toHaveLength(9);
});

test("a failed review does not use up the daily limit", async () => {
  const [place, author] = await Promise.all([newPlace(), member()]);
  await write(place, author);
  for (let i = 0; i < 10; i++) expect((await write(place, author)).status).toBe(409);
  expect((await write(await newPlace(), author)).status).toBe(200);
});

test("readers report a published review once, but not their own", async () => {
  const [place, author, reader] = await Promise.all([newPlace(), member(), member()]);
  const review = await newReview(place, author);
  expect((await report(review.id)).status).toBe(401);
  expect((await report(review.id, author)).status).toBe(403);
  expect((await report(review.id, reader, "boring")).status).toBe(400);
  expect((await report(review.id, reader)).status).toBe(204);
  expect((await report(review.id, reader, "untrue")).status).toBe(204);
  const found = await getDb().select().from(reviewReports).where(eq(reviewReports.review_id, review.id));
  expect(found).toMatchObject([{ user_id: reader.id, reason: "spam" }]);
  const waiting = await newReview(await newPlace(), author, { status: "pending" });
  expect((await report(waiting.id, reader)).status).toBe(404);
});
