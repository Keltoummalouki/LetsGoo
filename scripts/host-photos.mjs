// Copies the catalog's Wikimedia and Unsplash photos into public/images/places, resized,
// and writes the SQL that points each place at its copy, and the SQL that undoes it.
// It only reads the database.
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { loadEnvironment, validateConfig } from "./db-check.mjs";
import { photoSql, readPairs } from "./photo-sql.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const folder = "images/places";
const sqlFile = "supabase/catalog/2-photos-on-site.sql";
const undoFile = "supabase/catalog/undo-photos-on-site.sql";
const remote = /^https:\/\/(thumb|upload)\.wikimedia\.org\/|^https:\/\/images\.unsplash\.com\//;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const config = validateConfig(await loadEnvironment());
if (config.error) throw new Error(config.error);

const places = [];
for (;;) {
  const url = new URL("/rest/v1/places", config.url);
  url.search = new URLSearchParams({
    select: "slug,image,visit",
    order: "slug",
    limit: "1000",
    offset: String(places.length),
  });
  const response = await fetch(url, { headers: { apikey: config.key } });
  if (!response.ok) throw new Error(`Could not read places (${response.status}).`);
  const batch = await response.json();
  places.push(...batch);
  if (batch.length < 1000) break;
}

// Keep the pairs from earlier runs: another project may still need them.
const photos = new Map(readPairs(await readFile(resolve(root, sqlFile), "utf8")));
const taken = new Set(photos.values());
// Places can share a photo, so each address is copied once.
for (const { slug, image, visit } of places)
  [image, ...(visit?.photos ?? [])].forEach((url, i) => {
    if (!remote.test(url) || photos.has(url)) return;
    let number = i + 1;
    while (taken.has(`/${folder}/${slug}-${number}.webp`)) number += 1;
    const path = `/${folder}/${slug}-${number}.webp`;
    taken.add(path);
    photos.set(url, path);
  });

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      headers: { "User-Agent": "photo-copy-script/1.0" },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return Buffer.from(await response.arrayBuffer());
    if (attempt === 4 || (response.status !== 429 && response.status < 500))
      throw new Error(`HTTP ${response.status}`);
    await wait(Number(response.headers.get("retry-after") || attempt * 3) * 1000);
  }
}

await mkdir(resolve(root, "public", folder), { recursive: true });
const queue = [...photos];
const failed = [];
let copied = 0;
let bytes = 0;
// A few at a time, to stay polite to the photo hosts.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [url, path] = next;
      const target = resolve(root, "public", path.slice(1));
      if (await access(target).then(() => true, () => false)) continue;
      try {
        const photo = await sharp(await download(url))
          .rotate()
          .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 78 })
          .toBuffer();
        await writeFile(target, photo);
        copied += 1;
        bytes += photo.length;
      } catch (error) {
        failed.push(`${url}: ${error.message}`);
        photos.delete(url);
      }
    }
  }),
);

if (photos.size) {
  const pairs = [...photos];
  await writeFile(
    resolve(root, sqlFile),
    photoSql(
      `-- DEV and PRODUCTION. Points places at the photo copies in public/${folder}.
-- Made by npm run photos.
--
-- PRODUCTION: deploy the site with those files FIRST. Run early, every photo breaks until
-- you deploy; undo-photos-on-site.sql puts the original addresses back.
-- It only replaces the exact addresses below, so photos you changed yourself stay.
-- Running it twice is safe. The credits in each description still apply.`,
      pairs,
    ),
  );
  await writeFile(
    resolve(root, undoFile),
    photoSql(
      `-- DEV and PRODUCTION. Undoes 2-photos-on-site.sql: photos load from their original
-- address again. Use it when the site does not have the photo files yet.
-- Made by npm run photos. Running it twice is safe.`,
      pairs.map(([url, path]) => [path, url]),
    ),
  );
}
console.log(`${copied} photos copied (${(bytes / 1e6).toFixed(1)} MB), ${photos.size} in ${sqlFile}.`);
if (failed.length) {
  console.error(`${failed.length} failed. Run again to retry:\n${failed.join("\n")}`);
  process.exitCode = 1;
}
