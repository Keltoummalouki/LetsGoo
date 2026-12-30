import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { photoSql, readPairs } from "./photo-sql.mjs";

const load = async (name) =>
  readPairs(await readFile(new URL(`../supabase/catalog/${name}`, import.meta.url), "utf8"));

test("photo addresses survive being written and read back", () => {
  const pairs = [["https://example.test/l'hermitage(1).jpg", "/images/places/a-1.webp"]];
  assert.deepEqual(readPairs(photoSql("-- note", pairs)), pairs);
});

test("the undo script reverses every photo change", async () => {
  const pairs = await load("2-photos-on-site.sql");
  assert.ok(pairs.length > 0);
  assert.equal(new Set(pairs.map(([, copy]) => copy)).size, pairs.length);
  assert.deepEqual(
    await load("undo-photos-on-site.sql"),
    pairs.map(([from, to]) => [to, from]),
  );
});
