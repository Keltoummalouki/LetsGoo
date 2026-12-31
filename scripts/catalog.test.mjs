import assert from "node:assert/strict";
import test from "node:test";
import { homePicks, liveCatalog, localCatalog, openCatalog } from "../src/lib/catalog.ts";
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
// Answers each request with what the test prepared, and notes what was asked.
function answering(t, answer) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (address) => {
    asked.push(new URL(address, "http://site.test"));
    const [status, body] = answer(asked.at(-1));
    return Response.json(body, { status });
  });
  return asked;
}
test("a search only sends the filters in use", async (t) => {
  const asked = answering(t, () => [200, { items: [] }]);
  await find(liveCatalog([]), { q: "thé & jeux", kids: "yes" }, 2, { together: true });
  assert.equal(asked[0].pathname, "/api/places");
  assert.deepEqual(Object.fromEntries(asked[0].searchParams), {
    q: "thé & jeux", kids: "yes", page: "2", size: "12", together: "true",
  });
});
test("long lists of cards are asked for in parts", async (t) => {
  const asked = answering(t, (url) => [200, url.searchParams.get("ids").split(",").map((id) => ({ id }))]);
  const ids = Array.from({ length: 230 }, (_, i) => String(i));
  const found = await liveCatalog([]).cards(ids);
  assert.deepEqual(found.map((card) => card.id), ids);
  assert.equal(asked.length, 3);
});
test("a missing place is not a failure, but a broken server is", async (t) => {
  let answer = [404, { error: { code: "not_found", message: "Place not found." } }];
  answering(t, () => answer);
  assert.equal(await liveCatalog([]).place("gone"), null);
  answer = [500, { error: { code: "server_error", message: "Something went wrong." } }];
  await assert.rejects(liveCatalog([]).place("gone"), /went wrong/);
  await assert.rejects(openCatalog(), /went wrong/);
});
