import assert from "node:assert/strict";
import test from "node:test";
import { businessHref, explain, isPremium, ownerChanges } from "../src/lib/business.ts";
import { changedByOwner, changedValues, demoPlaces } from "../src/lib/data.ts";

test("owners only send their own part of a place, without its brand", () => {
  const sent = ownerChanges({
    ...demoPlaces[0],
    owner_id: "someone",
    visit: { franchise: "Brand", bookingUrl: "https://x.test" },
  });
  assert.deepEqual(sent.visit, { bookingUrl: "https://x.test" });
  for (const key of ["id", "name", "slug", "category", "neighborhood", "published", "owner_id", "verified_at"])
    assert.ok(!(key in sent), key);
  assert.ok(!("visit" in ownerChanges({ ...demoPlaces[0], visit: null })));
});
test("premium lasts through its last day in Casablanca", () => {
  // Midnight in Casablanca, where the clock follows UTC in January 2027.
  assert.equal(isPremium("2027-01-31", new Date("2027-01-31T23:59:00Z")), true);
  assert.equal(isPremium("2027-01-31", new Date("2027-02-01T00:01:00Z")), false);
  assert.equal(isPremium(null), false);
});
test("only edited values are sent", () => {
  const before = { price: 10, audience: ["Solo"], tips: "" };
  assert.deepEqual(changedValues(before, { ...before, audience: ["Solo"] }), {});
  assert.deepEqual(changedValues(before, { price: null, audience: [], tips: "" }), {
    price: null,
    audience: [],
  });
});
test("a page changed by its owner waits to be checked again", () => {
  const place = (owner_updated_at, verified_at) => ({ owner_updated_at, verified_at });
  assert.equal(changedByOwner(place(null, null)), false);
  assert.equal(changedByOwner(place("2026-07-10T10:00:00Z", null)), true);
  assert.equal(changedByOwner(place("2026-07-10T10:00:00Z", "2026-07-09T10:00:00Z")), true);
  assert.equal(changedByOwner(place("2026-07-10T10:00:00Z", "2026-07-10T11:00:00Z")), false);
});
test("links skip empty values, and problems name their field", () => {
  assert.equal(businessHref({ section: "add", place: "" }), "/business?section=add");
  assert.equal(businessHref(), "/business");
  assert.equal(explain({ code: "x", message: "Other" }), "Other");
  assert.equal(explain({ code: "x", message: "M", fields: { business_name: "Too short." } }), "business name: Too short.");
  assert.equal(explain({ code: "x", message: "M", fields: { "": "Choose a place." } }), "Choose a place.");
});
