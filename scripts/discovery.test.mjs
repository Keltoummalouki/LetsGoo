import assert from "node:assert/strict";
import test from "node:test";
import { exploreHref, filterPlaces, pageNumbers, paginate, readPage } from "../src/lib/discovery.ts";

const place = (id, price) => ({
  id, price, name: id, published: true, category: "Culture", neighborhood: "Anfa",
  description: "", activities: "", audience: [], outdoor: false, kid_friendly: false,
});
const places = [place("unknown", null), place("costly", 200), place("cheap", 40), place("free", 0)];
const none = { q: "", category: "", area: "", group: "", budget: "", entry: "", setting: "", kids: "", rating: "", sort: "" };
const ids = (filters) => filterPlaces(places, new Map(), { ...none, ...filters }).map((p) => p.id);

test("unconfirmed prices stay out of every price filter", () => {
  assert.deepEqual(ids({}), ["unknown", "costly", "cheap", "free"]);
  assert.deepEqual(ids({ budget: "50" }), ["cheap", "free"]);
  assert.deepEqual(ids({ budget: "0" }), ["free"]);
  assert.deepEqual(ids({ entry: "free" }), ["free"]);
  assert.deepEqual(ids({ entry: "paid" }), ["costly", "cheap"]);
});
test("unconfirmed prices sort last", () => {
  assert.deepEqual(ids({ sort: "price" }), ["free", "cheap", "costly", "unknown"]);
});
test("pages split the results and stay in range", () => {
  const items = Array.from({ length: 57 }, (_, i) => i);
  assert.deepEqual(paginate(items, 1).items, items.slice(0, 12));
  assert.deepEqual(paginate(items, 5), { page: 5, pages: 5, start: 48, items: items.slice(48) });
  assert.equal(paginate(items, 99).page, 5);
  assert.deepEqual(paginate([], 3), { page: 1, pages: 1, start: 0, items: [] });
  assert.equal(paginate(items.slice(0, 12), 1).pages, 1);
});
test("the page is read from and written to the URL", () => {
  const read = (query) => readPage(new URLSearchParams(query));
  assert.equal(read("page=3"), 3);
  for (const bad of ["", "page=0", "page=-2", "page=1.5", "page=abc"]) assert.equal(read(bad), 1);
  assert.equal(exploreHref({ category: "Culture" }, 2), "/explore?category=Culture&page=2");
  assert.equal(exploreHref({ category: "Culture" }, 1), "/explore?category=Culture");
});
test("long page lists collapse around the current page", () => {
  assert.deepEqual(pageNumbers(2, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageNumbers(1, 10), [1, 2, 3, 4, 5, null, 10]);
  assert.deepEqual(pageNumbers(5, 10), [1, null, 4, 5, 6, null, 10]);
  assert.deepEqual(pageNumbers(10, 10), [1, null, 6, 7, 8, 9, 10]);
});
test("search ignores accents, punctuation and word order", () => {
  const catalog = [
    { ...place("mosque", 0), name: "Hassan II Mosque", activities: "Guided tour", neighborhood: "Aïn Diab" },
    { ...place("church", 0), name: "Sacré-Cœur", category: "Musée", neighborhood: "Maârif" },
    { ...place("studio", 0), name: "L’Atelier" },
  ];
  const find = (q) => filterPlaces(catalog, new Map(), { ...none, q }).map((p) => p.id);
  for (const q of ["Aïn Diab", "ain diab", "DIAB  ain", "ain-diab", "mosque tour", "tour mosque"])
    assert.deepEqual(find(q), ["mosque"], q);
  for (const q of ["maarif", "musee", "sacre coeur", "Sacré-Cœur"]) assert.deepEqual(find(q), ["church"], q);
  assert.deepEqual(find("l'atelier"), ["studio"]);
  assert.deepEqual(find("mosque bowling"), []);
  assert.equal(find("  ").length, 3);
});
