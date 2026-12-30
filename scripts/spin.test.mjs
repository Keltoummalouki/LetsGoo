import assert from "node:assert/strict";
import test from "node:test";
import { pegPush, spinFrames, spinTo } from "../src/lib/spin.ts";

const underPointer = (angle, slices) =>
  Math.round((((-angle % 360) + 360) % 360) / (360 / slices)) % slices;

test("a wheel thrown backwards stops on the chosen slice too", () => {
  let angle = 40;
  for (const slices of [6, 7, 12])
    for (let slice = 0; slice < slices; slice++)
      for (const n of [0, 0.5, 0.999]) {
        const next = spinTo(angle, slice, slices, () => n, -1);
        assert.ok(angle - next >= 1800 && angle - next < 2160);
        angle = next;
        assert.equal(underPointer(angle, slices), slice);
      }
});
test("a spin starts where the wheel is and ends where it must, without running past", () => {
  for (const way of [1, -1])
    for (const thrown of [true, false]) {
      const from = 25;
      const to = spinTo(from, 2, 6, () => 0.9, way);
      const { wheel } = spinFrames(from, to, 6, 250, thrown);
      assert.equal(wheel.length, 251);
      assert.equal(wheel[0], from);
      assert.equal(wheel.at(-1), to);
      const ahead = wheel.map((angle) => (angle - from) * way);
      assert.ok(Math.max(...ahead) <= (to - from) * way);
      // Only a wheel started with the button is drawn back first.
      assert.equal(Math.min(...ahead) < 0, !thrown);
      assert.ok(Math.min(...ahead) >= -12);
    }
});
test("each peg pushes the pointer aside and lets it go again", () => {
  // With six slices the first peg meets the pointer at 30 degrees.
  assert.equal(pegPush(29, 6), 0);
  assert.ok(pegPush(31, 6) > 0 && pegPush(34, 6) > pegPush(31, 6));
  assert.equal(pegPush(36, 6), 0);
  assert.equal(pegPush(-29, 6, -1), 0);
  assert.ok(pegPush(-31, 6, -1) > 0);
});
test("every peg that goes by kicks the pointer once, however fast", () => {
  for (const slices of [6, 7, 12])
    for (const way of [1, -1]) {
      const to = spinTo(0, 1, slices, () => 0.5, way);
      const { pointer } = spinFrames(0, to, slices, 250, true);
      const pegs = Math.round((to * way * slices) / 360);
      assert.equal(pointer.filter((lean) => lean === -way).length, pegs);
    }
});
test("the pointer leans against the turn, and hangs straight at the end", () => {
  for (const slices of [6, 7, 12])
    for (const way of [1, -1])
      for (const n of [0, 0.5, 0.999]) {
        const to = spinTo(0, 1, slices, () => n, way);
        const { pointer } = spinFrames(0, to, slices, 250);
        assert.ok(pointer.every((lean) => lean * way <= 0 && Math.abs(lean) <= 1));
        assert.ok(Math.abs(pointer.at(-1)) < 0.02);
      }
});
