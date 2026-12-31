import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays, durationText, localTime, moneyText, mostPeople, mostTaken, startsOn, toInstant, totalFor, unitsFor, whenOf, whenText,
} from "../src/lib/booking.ts";
import { days } from "../src/lib/visit.ts";

const daily = (shift) => Object.fromEntries(days.map((day) => [day, shift]));
const at = (time, date = "2027-01-02") => new Date(`${date}T${time}:00Z`);
const plan = (shift, rest = {}) => ({ schedule: daily(shift), closed: new Set(), step: 60, minutes: 60, ...rest });
const shown = (date, options) => startsOn(date, options).map((start) => localTime(start).time);

// Dates of early 2026, whose clock changes are settled: Ramadan ran from 15 February to 22 March.
test("times follow the clocks of Casablanca", () => {
  assert.equal(toInstant("2026-01-03", 18 * 60).toISOString(), "2026-01-03T17:00:00.000Z");
  assert.equal(toInstant("2026-02-20", 18 * 60).toISOString(), "2026-02-20T18:00:00.000Z");
  // Past midnight counts on from the opening day.
  assert.equal(toInstant("2026-01-03", 25 * 60).toISOString(), "2026-01-04T00:00:00.000Z");
  assert.deepEqual(localTime(new Date("2026-01-03T23:30:00Z")), { date: "2026-01-04", time: "00:30" });
  for (const date of ["2026-02-14", "2026-02-20", "2026-03-22", "2026-07-01", "2027-01-02", "2027-02-20"])
    for (let minutes = 9 * 60; minutes < 23 * 60; minutes += 60)
      assert.equal(localTime(toInstant(date, minutes)).time, `${String(minutes / 60).padStart(2, "0")}:00`);
});
test("a time that the clock change skips is not offered", () => {
  // 2:00 becomes 3:00 when Ramadan ends.
  const night = shown("2026-03-22", plan({ open: "22:00", close: "05:00" })).filter((time) => time < "05:00");
  assert.deepEqual(night, ["00:00", "01:00", "03:00", "04:00"]);
});
test("times fit inside the opening hours and around the break", () => {
  assert.deepEqual(shown("2027-01-02", plan({ open: "10:00", close: "13:00" })), ["10:00", "11:00", "12:00"]);
  assert.deepEqual(shown("2027-01-02", plan({ open: "10:00", close: "13:00" }, { minutes: 90, step: 30 })), ["10:00", "10:30", "11:00", "11:30"]);
  assert.deepEqual(
    shown("2027-01-02", plan({ open: "10:00", close: "18:00", pause: { start: "12:30", end: "14:00" } }, { minutes: 120, step: 120 })),
    ["10:00", "14:00", "16:00"],
  );
  assert.deepEqual(shown("2027-01-02", plan({ open: "10:00", close: "11:00" }, { minutes: 90 })), []);
});
test("a night belongs to the day it opened", () => {
  const schedule = { Saturday: { open: "22:00", close: "02:00" } };
  const night = { schedule, closed: new Set(), step: 60, minutes: 60 };
  assert.deepEqual(shown("2027-01-02", night), ["22:00", "23:00"]);
  assert.deepEqual(shown("2027-01-03", night), ["00:00", "01:00"]);
  assert.deepEqual(shown("2027-01-03", { ...night, closed: new Set(["2027-01-02"]) }), []);
  assert.deepEqual(shown("2027-01-03", { ...night, closed: new Set(["2027-01-03"]) }), ["00:00", "01:00"]);
});
test("only bookings that happen together share the capacity", () => {
  const taken = [
    { starts_at: at("10:00"), ends_at: at("11:00"), units: 3 },
    { starts_at: at("11:00"), ends_at: at("12:00"), units: 4 },
    { starts_at: at("11:30"), ends_at: at("12:30"), units: 2 },
  ];
  assert.equal(mostTaken(taken, at("10:00"), at("12:00")), 6);
  assert.equal(mostTaken(taken, at("10:00"), at("11:00")), 3);
  assert.equal(mostTaken(taken, at("12:00"), at("13:00")), 2);
  assert.equal(mostTaken(taken, at("12:30"), at("13:00")), 0);
  assert.equal(mostTaken([], at("10:00"), at("11:00")), 0);
});
test("people pay each, or by lane, table or room", () => {
  const person = { price_per: "person", capacity: 8, max_people: 10 };
  const lane = { price_per: "group", capacity: 4, max_people: 6 };
  assert.equal(totalFor(person, { minutes: 60, price: 80.1 }, 3), 240.3);
  assert.equal(mostPeople(person), 8);
  assert.deepEqual([1, 6, 7, 24].map((people) => unitsFor(lane, people)), [1, 1, 2, 4]);
  assert.equal(totalFor(lane, { minutes: 60, price: 200 }, 7), 400);
  assert.equal(mostPeople(lane), 24);
});
test("durations, prices and dates read well", () => {
  assert.deepEqual([30, 60, 90].map(durationText), ["30 min", "1 h", "1 h 30 min"]);
  assert.deepEqual([0, 80, 1240.5].map(moneyText), ["Free", "80 MAD", "1,240.50 MAD"]);
  assert.equal(whenText(whenOf({ starts_at: new Date("2026-01-03T17:00:00Z"), ends_at: new Date("2026-01-03T18:00:00Z") })), "Saturday 3 January 2026, 18:00–19:00");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
