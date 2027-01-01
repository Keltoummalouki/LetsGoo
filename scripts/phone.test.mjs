import assert from "node:assert/strict";
import test from "node:test";
import { readPhone } from "../src/lib/phone.ts";

const number = (text, country) => readPhone(text, country)?.number;

test("a number without a country code is Moroccan, however it is spaced", () => {
  for (const text of ["0612345678", "06 12 34 56 78", "06.12.34.56.78", "612345678", " 0612-345678 "])
    assert.equal(number(text), "+212612345678");
});
test("the chosen country decides what a local number means", () => {
  assert.equal(number("06 12 34 56 78", "FR"), "+33612345678");
});
test("a number with its own country code keeps it", () => {
  for (const text of ["+33 6 12 34 56 78", "0033612345678"]) {
    assert.equal(number(text), "+33612345678");
    assert.equal(readPhone(text).country, "FR");
  }
});
test("what is not a real number is refused", () => {
  for (const text of ["", "call me", "------", "061234567", "06123456789", "0111111111", "call 0612345678"])
    assert.equal(number(text), undefined);
  assert.equal(number("0612345678", "US"), undefined);
});
