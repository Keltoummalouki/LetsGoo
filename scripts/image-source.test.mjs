import assert from "node:assert/strict";
import test from "node:test";
import { canOptimize, imageHosts } from "../src/lib/image-source.ts";

const hosts = imageHosts("https://project.supabase.co");
const ok = (src) => canOptimize(src, hosts);

test("catalog photos and uploads go through the optimizer", () => {
  assert.ok(ok("/images/bowling-lanes.jpg"));
  assert.ok(ok("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/A.jpg/1280px-A.jpg"));
  assert.ok(ok("https://images.unsplash.com/photo-1?w=1100&q=85"));
  assert.ok(ok("https://project.supabase.co/storage/v1/object/public/place-images/a.jpg"));
});
test("anything else loads directly", () => {
  for (const src of [
    "https://example.com/a.jpg",
    "http://thumb.wikimedia.org/wikipedia/commons/a.jpg",
    "https://thumb.wikimedia.org.example.com/wikipedia/commons/a.jpg",
    "https://project.supabase.co/storage/v1/object/public/other/a.jpg",
    "//example.com/a.jpg",
    "not a url",
  ])
    assert.equal(ok(src), false, src);
});
test("a missing or invalid Supabase URL is ignored", () => {
  assert.equal(imageHosts("").length, 3);
  assert.equal(imageHosts("nope").length, 3);
});
