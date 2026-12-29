import assert from "node:assert/strict";
import test from "node:test";
import { filterPlaces } from "../src/lib/discovery.ts";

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
