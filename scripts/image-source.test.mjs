import assert from "node:assert/strict";
import test from "node:test";
import { canOptimize, imageHosts } from "../src/lib/image-source.ts";

const hosts = imageHosts("https://photos.example.com/places");
const ok = (src) => canOptimize(src, hosts);

test("catalog photos and uploads go through the optimizer", () => {
  assert.ok(ok("/images/bowling-lanes.jpg"));
  assert.ok(ok("/uploads/a.jpg"));
  assert.ok(ok("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/A.jpg/1280px-A.jpg"));
  assert.ok(ok("https://images.unsplash.com/photo-1?w=1100&q=85"));
  assert.ok(ok("https://photos.example.com/places/a.jpg"));
});
test("anything else loads directly", () => {
  for (const src of [
    "https://example.com/a.jpg",
    "http://thumb.wikimedia.org/wikipedia/commons/a.jpg",
    "https://thumb.wikimedia.org.example.com/wikipedia/commons/a.jpg",
    "https://photos.example.com/other/a.jpg",
    "//example.com/a.jpg",
    "not a url",
  ])
    assert.equal(ok(src), false, src);
});
test("a missing or invalid photo storage address is ignored", () => {
  assert.equal(imageHosts("").length, 3);
  assert.equal(imageHosts("nope").length, 3);
});
