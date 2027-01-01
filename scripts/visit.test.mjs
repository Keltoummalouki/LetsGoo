import assert from "node:assert/strict";
import test from "node:test";
import { openStatus, socialLink, visitFields } from "../src/lib/visit.ts";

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
test("a shift past midnight stays open into the next day", () => {
  const late = {
    Sunday: { open: "18:00", close: "02:00" },
    Monday: { open: "18:00", close: "00:00" },
    Tuesday: { open: "19:00", close: "04:00", pause: { start: "23:30", end: "00:30" } },
  };
  assert.deepEqual(openStatus(late, at("01:59")), { open: true, detail: "Until 02:00" });
  assert.deepEqual(openStatus(late, at("02:00")), { open: false, detail: "Opens 18:00" });
  assert.deepEqual(openStatus(late, at("23:59")), { open: true, detail: "Until 00:00" });
  assert.deepEqual(openStatus(late, at("00:00", "07")), { open: false, detail: "Opens 19:00" });
  assert.deepEqual(openStatus(late, at("23:45", "07")), { open: false, detail: "Opens tomorrow 00:30" });
  assert.deepEqual(openStatus(late, at("00:15", "08")), { open: false, detail: "Opens 00:30" });
  assert.deepEqual(openStatus(late, at("03:00", "08")), { open: true, detail: "Until 04:00" });
  assert.deepEqual(openStatus(late, at("04:00", "08")), { open: false, detail: "Opens Sunday 18:00" });
});
test("late closing times save, and impossible hours do not", () => {
  const save = (shift) => visitFields({ schedule: { Friday: shift } }).hours.split("\n")[4];
  assert.equal(save({ open: "18:00", close: "02:00" }), "Friday: 18:00–02:00");
  assert.equal(
    save({ open: "18:00", close: "04:00", pause: { start: "23:30", end: "00:30" } }),
    "Friday: 18:00–23:30, 00:30–04:00",
  );
  assert.throws(() => save({ open: "10:00", close: "10:00" }), /must differ/);
  assert.throws(() => save({ open: "10:00", close: "" }), /opening and a closing time/);
  for (const pause of [{ start: "08:00", end: "09:00" }, { start: "14:00", end: "13:00" }, { start: "", end: "13:00" }])
    assert.throws(() => save({ open: "10:00", close: "18:00", pause }), /break must fall/);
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
test("social pages are saved as links to that network only", () => {
  assert.equal(socialLink("instagram", " @lets.goo "), "https://www.instagram.com/lets.goo");
  assert.equal(socialLink("tiktok", "letsgoo"), "https://www.tiktok.com/@letsgoo");
  assert.equal(socialLink("instagram", "instagram.com/letsgoo?igsh=x"), "https://instagram.com/letsgoo");
  assert.equal(socialLink("tiktok", "http://www.tiktok.com/@letsgoo"), "https://www.tiktok.com/@letsgoo");
  const numbered = "https://www.facebook.com/profile.php?id=42";
  assert.equal(socialLink("facebook", numbered), numbered);
  for (const text of [
    "",
    "instagram.com",
    "https://www.instagram.com/",
    "https://evil.test/instagram.com",
    "https://instagram.com@evil.test/x",
    "https://notinstagram.com/x",
    "https://www.facebook.com/letsgoo",
    "javascript:alert(1)",
    "two words",
    "..",
  ])
    assert.equal(socialLink("instagram", text), "", text);
});
