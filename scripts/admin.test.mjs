import assert from "node:assert/strict";
import test from "node:test";
import {
  adminHref,
  dealState,
  errorText,
  premiumState,
  slugify,
} from "../src/lib/admin.ts";
import { matches } from "../src/lib/discovery.ts";

test("slugs are valid for French and Arabic names", () => {
  assert.equal(
    slugify("Café de l’Océan, Aïn Diab!"),
    "cafe-de-locean-ain-diab",
  );
  assert.equal(slugify("  --Bowling   80 -- "), "bowling-80");
  assert.equal(slugify("مقهى"), "");
});
test("premium needs renewing in its last 30 days, and once it has ended", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  for (const [until, state] of [
    [null, "never"],
    ["2026-12-31", "ended"],
    ["2027-01-01", "ending"],
    ["2027-01-31", "ending"],
    ["2027-02-01", "on"],
  ])
    assert.equal(premiumState(until, now), state, String(until));
});
test("deal state uses the Casablanca date, inclusive of both ends", () => {
  const now = new Date("2026-07-10T12:00:00Z");
  const deal = (starts_on, expires_at) => ({ starts_on, expires_at });
  assert.equal(dealState(deal(null, "2026-07-10"), now), "live");
  assert.equal(dealState(deal("2026-07-10", "2026-07-20"), now), "live");
  assert.equal(dealState(deal("2026-07-11", "2026-07-20"), now), "scheduled");
  assert.equal(dealState(deal("2026-07-01", "2026-07-09"), now), "ended");
  // 23:30 UTC is already the next day in Casablanca.
  assert.equal(
    dealState(deal(null, "2026-07-10"), new Date("2026-07-10T23:30:00Z")),
    "ended",
  );
});
test("search ignores accents and case", () => {
  assert.ok(matches("ain", "Aïn Diab"));
  assert.ok(matches("", null));
  assert.ok(!matches("rabat", "Anfa", undefined));
});
test("links skip empty values and problems are explained", () => {
  assert.equal(
    adminHref("deals", { edit: "new", place: undefined }),
    "/admin?section=deals&edit=new",
  );
  assert.match(errorText({ code: "in_use", message: "x" }), /still in use/);
  assert.equal(
    errorText({ code: "invalid", message: "x", fields: { expires_at: "Pick a date." } }),
    "expires at: Pick a date.",
  );
  assert.equal(errorText({ code: "other", message: "Other" }), "Other");
});
