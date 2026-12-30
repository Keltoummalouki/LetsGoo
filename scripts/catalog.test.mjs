import assert from "node:assert/strict";
import test from "node:test";
import { allRows, homePicks, localCatalog, openCatalog } from "../src/lib/catalog.ts";
import { emptyFilters } from "../src/lib/discovery.ts";

const place = (id, more = {}) => ({
  id, slug: id, name: id, published: true, category: "Culture", neighborhood: "City center",
  description: "", activities: "", address: "", image: "", price: 50, audience: [],
  outdoor: false, kid_friendly: false, ...more,
});
const review = (id, place_id, rating) => ({ id, place_id, user_id: id, rating, body: "" });
const find = (catalog, filters, ...rest) =>
  catalog.search({ ...emptyFilters, ...filters }, ...rest);

test("facets list only what is published, by city", () => {
  const { facets } = localCatalog([
    place("a"),
    place("b", { city: "Rabat", category: "Nature" }),
    place("draft", { category: "Old name", published: false }),
  ]);
  assert.deepEqual(facets, [
    { city: "Casablanca", neighborhood: "City center", category: "Culture", places: 1 },
    { city: "Rabat", neighborhood: "City center", category: "Nature", places: 1 },
  ]);
});
test("the same neighborhood name in two cities stays apart", async () => {
  const catalog = localCatalog([place("a"), place("b", { city: "Rabat" })]);
  const ids = async (filters) => (await find(catalog, filters)).items.map((p) => p.id);
  assert.deepEqual(await ids({ area: "City center" }), ["a", "b"]);
  assert.deepEqual(await ids({ area: "City center", city: "Rabat" }), ["b"]);
  assert.deepEqual(await ids({ city: "Casablanca" }), ["a"]);
});
test("cards carry their rating, and popular places come first", async () => {
  const catalog = localCatalog(
    [place("a"), place("b"), place("c")],
    [review("1", "b", 5), review("2", "b", 2), review("3", "c", 5)],
  );
  const { items, total } = await find(catalog, { sort: "popular" }, 1, { size: 2 });
  assert.equal(total, 3);
  assert.deepEqual(
    items.map((p) => [p.id, p.rating, p.review_count]),
    [["b", 3.5, 2], ["c", 5, 1]],
  );
});
test("home picks never repeat a popular place", async () => {
  const together = { audience: ["Friends"], price: 0 };
  const picks = await homePicks(
    localCatalog(["a", "b", "c", "d", "e"].map((id) => place(id, together))),
  );
  assert.deepEqual(picks.popular.map((p) => p.id), ["a", "b", "c"]);
  assert.deepEqual(picks.weekend.map((p) => p.id), ["d", "e"]);
  assert.deepEqual(picks.free.map((p) => p.id), ["d", "e"]);
});
test("long lists are read past the API's 1000-row limit", async () => {
  const all = Array.from({ length: 2300 }, (_, i) => i);
  const asked = [];
  const rows = await allRows(async (from, to) => {
    asked.push(from);
    return { data: all.slice(from, to + 1), error: null };
  });
  assert.equal(rows.length, 2300);
  assert.deepEqual(asked, [0, 1000, 2000]);
});
test("a database without the new views still works, and other errors do not pass", async () => {
  const client = (errorCode) => ({
    from: (table) => {
      const reply =
        table === "place_facets"
          ? { data: null, error: { code: errorCode, message: "x" } }
          : { data: table === "places" ? [place("a")] : [], error: null };
      const query = { select: () => query, order: () => query, range: async () => reply };
      return query;
    },
  });
  const catalog = await openCatalog(client("PGRST205"));
  assert.equal(catalog.moderated, false);
  assert.equal((await find(catalog, {})).total, 1);
  await assert.rejects(openCatalog(client("500")));
});
test("someone's latest reviews come with their place, and never one that is unpublished", async () => {
  const review = (id, place_id, user_id) => ({ id, place_id, user_id, rating: 4, body: "Good." });
  const catalog = localCatalog(
    [place("a"), place("b", { published: false })],
    [review("1", "a", "me"), review("2", "b", "me"), review("3", "a", "someone-else")],
  );
  const found = await catalog.ownReviews("me");
  assert.deepEqual(found.map(({ review, place }) => [review.id, place.id]), [["1", "a"]]);
});
