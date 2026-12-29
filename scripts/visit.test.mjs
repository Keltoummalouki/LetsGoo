import assert from "node:assert/strict";
import test from "node:test";
import { openStatus, visitFields } from "../src/lib/visit.ts";

// 2026-07-06 is a Monday. Casablanca runs one hour ahead of UTC in July.
const at = (time, day = "06") => new Date(`2026-07-${day}T${time}:00+01:00`);
const schedule = {
  Monday: { open: "10:00", close: "20:00", pause: { start: "13:00", end: "14:00" } },
  Tuesday: { open: "09:00", close: "18:00" },
};

test("open status follows the shift and midday break in Casablanca time", () => {
  assert.deepEqual(openStatus(schedule, at("09:59")), { open: false, detail: "Opens 10:00" });
  assert.deepEqual(openStatus(schedule, at("10:00")), { open: true, detail: "Until 13:00" });
  assert.deepEqual(openStatus(schedule, at("13:30")), { open: false, detail: "Opens 14:00" });
  assert.deepEqual(openStatus(schedule, at("14:00")), { open: true, detail: "Until 20:00" });
});
test("closed places name the next opening day", () => {
  assert.deepEqual(openStatus(schedule, at("20:00")), { open: false, detail: "Opens tomorrow 09:00" });
  assert.deepEqual(openStatus(schedule, at("18:00", "07")), { open: false, detail: "Opens Monday 10:00" });
});
test("no schedule means no claim about being open", () => {
  assert.equal(openStatus(undefined, at("12:00")), null);
  assert.equal(openStatus({}, at("12:00")), null);
});
test("activity prices, photos and booking links are validated", () => {
  assert.throws(() => visitFields({ prices: { Bowling: { from: "" } } }), /price in MAD for Bowling/);
  assert.throws(() => visitFields({ prices: { Bowling: { from: "abc" } } }), /Bowling/);
  assert.throws(() => visitFields({ bookingUrl: "http://example.test" }), /HTTPS/);
  assert.throws(() => visitFields({ photos: ["javascript:alert(1)"] }), /HTTPS/);
  assert.doesNotThrow(() => visitFields({ prices: { Walk: { from: "0" } }, photos: ["https://example.test/a.jpg"] }));
});
