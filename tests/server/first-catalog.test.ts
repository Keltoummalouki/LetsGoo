import { expect, test } from "vitest";
import sitemap from "@/app/sitemap";
import { emptyFilters } from "@/lib/discovery";
import { getDb } from "@/server/db/client";
import { deals } from "@/server/db/schema";
import { firstCatalog, firstPlace } from "@/server/first-catalog";
import { newPlace } from "./helpers";

test("the first page load gets what the API would send", async () => {
  const place = await newPlace({ verified_at: new Date("2026-12-30"), audience: ["Solo"] });
  const draft = await newPlace({ published: false });
  await getDb().insert(deals).values({ place_id: place.id, title: "Now", expires_at: "2099-12-31" });
  expect(await firstCatalog.facets()).toMatchObject([{ city: "Casablanca", places: 1 }]);
  expect(await firstCatalog.search(emptyFilters, 1)).toMatchObject({ total: 1 });
  expect(await firstCatalog.search(emptyFilters, 1, { together: true })).toMatchObject({ total: 0 });
  expect(await firstCatalog.offers()).toMatchObject([{ deal: { title: "Now" }, place: { id: place.id } }]);
  expect((await firstPlace(place.slug))?.verified_at).toBe("2026-12-30T00:00:00.000Z");
  expect(await firstPlace(draft.slug)).toBeNull();
  const addresses = (await sitemap()).map((page) => page.url);
  expect(addresses.some((url) => url.endsWith(`/places/${place.slug}`))).toBe(true);
  expect(addresses.some((url) => url.endsWith(draft.slug))).toBe(false);
});
