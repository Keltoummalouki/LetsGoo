import { expect, test } from "@playwright/test";
import { member, must, newPlace, reviewText, server, visitor } from "./data";

// What the database itself allows, whatever the pages show.
test("a review stays private until an administrator approves it", async () => {
  const [place, author, admin] = await Promise.all([
    newPlace(),
    member(),
    member({ admin: true }),
  ]);
  // Claiming to be approved already, or older, has no effect.
  await must(
    author.client.from("reviews").insert({
      place_id: place.id,
      user_id: author.id,
      rating: 5,
      body: reviewText(),
      status: "published",
      created_at: "2001-01-01",
    }),
  );
  const seenBy = async (client = visitor()) =>
    must(client.from("reviews").select("*").eq("place_id", place.id));
  const [own] = await seenBy(author.client);
  expect(own.status).toBe("pending");
  expect(own.created_at > "2020").toBe(true);
  expect(await seenBy()).toEqual([]);

  await author.client.from("reviews").update({ status: "published" }).eq("id", own.id);
  expect(await seenBy()).toEqual([]);

  await must(admin.client.from("reviews").update({ status: "published" }).eq("id", own.id));
  expect(await seenBy()).toHaveLength(1);
  const card = () =>
    must(visitor().from("place_cards").select("rating,review_count").eq("id", place.id).single());
  expect(await card()).toEqual({ rating: 5, review_count: 1 });

  // Changing the text sends it back for approval.
  await must(author.client.from("reviews").update({ body: reviewText() }).eq("id", own.id));
  expect(await seenBy()).toEqual([]);
  expect(await card()).toEqual({ rating: null, review_count: 0 });
});

test("members cannot send more than ten reviews a day, even by deleting them", async () => {
  const [place, author] = await Promise.all([newPlace(), member()]);
  const send = () =>
    author.client
      .from("reviews")
      .insert({ place_id: place.id, user_id: author.id, rating: 3, body: reviewText() });
  for (let i = 0; i < 10; i++) {
    await must(send());
    await must(author.client.from("reviews").delete().eq("user_id", author.id));
  }
  expect((await send()).error?.message).toContain("today’s limit");
  const activity = await author.client.from("member_activity").delete().eq("user_id", author.id);
  expect(activity.error?.code).toBe("42501");
  const direct = await author.client.rpc("spend_daily_limit", {
    activity: "review",
    allowed: 99,
    message: "x",
  });
  expect(direct.error).not.toBeNull();
});

test("only administrators see reports, and approving settles them", async () => {
  const [place, author, reader, admin] = await Promise.all([
    newPlace(),
    member(),
    member(),
    member({ admin: true }),
  ]);
  const review = await must(
    server()
      .from("reviews")
      .insert({
        place_id: place.id,
        user_id: author.id,
        rating: 1,
        body: reviewText(),
        status: "published",
      })
      .select()
      .single(),
  );
  const report = (client = visitor()) =>
    client.from("review_reports").insert({ review_id: review.id, reason: "spam" });
  expect((await report()).error).not.toBeNull();
  expect((await report(author.client)).error).not.toBeNull();
  await must(report(reader.client));
  expect((await report(reader.client)).error?.code).toBe("23505");

  const reports = (client = reader.client) =>
    must(client.from("review_reports").select("*").eq("review_id", review.id));
  expect(await reports()).toEqual([]);
  expect(await reports(admin.client)).toHaveLength(1);
  await must(admin.client.from("reviews").update({ status: "hidden" }).eq("id", review.id));
  expect(await reports(admin.client)).toEqual([]);
  expect(
    await must(visitor().from("reviews").select("id").eq("id", review.id)),
  ).toEqual([]);
});

test("cards leave out drafts and the places of suspended owners", async () => {
  const owner = await must(
    server().from("owners").insert({ name: "E2E owner", suspended: true }).select().single(),
  );
  const [draft, suspended, shown] = await Promise.all([
    newPlace({ published: false }),
    newPlace({ owner_id: owner.id }),
    newPlace(),
  ]);
  const cards = await must(
    visitor()
      .from("place_cards")
      .select("id")
      .in("id", [draft.id, suspended.id, shown.id]),
  );
  expect(cards).toEqual([{ id: shown.id }]);
  await must(server().from("places").delete().eq("id", suspended.id));
  await must(server().from("owners").delete().eq("id", owner.id));
});
