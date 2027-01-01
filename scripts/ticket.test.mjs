import assert from "node:assert/strict";
import test from "node:test";
import decodeQR from "qr/decode.js";
import { qrPath } from "../src/lib/qr.ts";
import { bookingState, passState, passText, planText, readCode } from "../src/lib/ticket.ts";

test("scanned links and typed codes give the same code", () => {
  for (const text of ["https://letsgoo.test/tickets/K7QM4XRT", "k7qm 4xrt", "K7QM-4XRT", "/tickets/K7QM4XRT?a=1#b"])
    assert.equal(readCode(text), "K7QM4XRT");
  assert.equal(readCode("PK7QM4XRT"), "PK7QM4XRT");
  for (const text of ["", "https://example.com", "K7QM4XR", "K7QM4XR0", "AK7QM4XRT", "https://x.test/tickets/", "K7QM4XRTPP"])
    assert.equal(readCode(text), "", text);
});
test("a booking lets people in once, on its day", () => {
  const at = (time) => new Date(`2027-01-02T${time}:00Z`);
  const booking = { status: "confirmed", checked_in_at: null, starts_at: at("22:00"), ends_at: new Date("2027-01-03T01:00:00Z") };
  const state = (today, now, change = {}) => bookingState({ ...booking, ...change }, "2027-01-02", today, now);
  assert.equal(state("2027-01-01", new Date("2027-01-01T22:00:00Z")), "early");
  assert.equal(state("2027-01-02", at("09:00")), "ready");
  // It runs past midnight.
  assert.equal(state("2027-01-03", new Date("2027-01-03T00:30:00Z")), "ready");
  assert.equal(state("2027-01-03", new Date("2027-01-03T02:00:00Z")), "over");
  assert.equal(state("2027-01-02", at("22:00"), { checked_in_at: at("21:50") }), "used");
  assert.equal(state("2027-01-02", at("22:00"), { status: "cancelled" }), "cancelled");
});
test("a pass works until its last day or its last entry", () => {
  const pass = { status: "active", valid_until: "2027-01-02" };
  assert.equal(passState({ status: "waiting", valid_until: null }, 10, "2027-01-02"), "waiting");
  assert.equal(passState(pass, null, "2027-01-02"), "ready");
  assert.equal(passState(pass, 1, "2027-01-03"), "over");
  assert.equal(passState(pass, 0, "2027-01-02"), "used");
  assert.equal(passState({ ...pass, status: "cancelled" }, 3, "2027-01-02"), "cancelled");
});
test("passes describe themselves", () => {
  assert.equal(planText({ entries: null, days: 1 }), "Unlimited entries · valid for one day");
  assert.equal(planText({ entries: 10, days: 90 }), "10 entries · valid for 90 days");
  assert.equal(passText({ entries: 10, left: 9, days: 90, valid_until: "2027-01-02" }), "9 of 10 entries left · until Saturday 2 January 2027");
  assert.equal(passText({ entries: 1, left: 1, days: 1, valid_until: null }), "1 entry · valid for one day");
});
test("the drawn QR code can be read back", () => {
  const link = "https://letsgoo.keltoummalouki.com/tickets/PK7QM4XRT";
  const { size, path } = qrPath(link);
  const scale = 6;
  const image = { width: size * scale, height: size * scale, data: new Uint8ClampedArray((size * scale) ** 2 * 4).fill(255) };
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)/g))
    for (let dy = 0; dy < scale; dy++)
      for (let dx = 0; dx < scale; dx++)
        image.data.fill(0, ((y * scale + dy) * image.width + x * scale + dx) * 4, ((y * scale + dy) * image.width + x * scale + dx) * 4 + 3);
  assert.equal(decodeQR(image), link);
});
