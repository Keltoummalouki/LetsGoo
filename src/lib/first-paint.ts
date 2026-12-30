import { cache } from "react";
import { unstable_cache } from "next/cache";
import { homePicks, openCatalog } from "./catalog";
import { emptyFilters, exploreHref, type Filters } from "./discovery";
import { supabase } from "./supabase";

// What the server puts in the HTML, so places show before any script runs.
// The browser then asks again, so an answer up to a minute old is fine.
const fresh = { revalidate: 60 };
const patience = 3000;

const open = cache(() => openCatalog(supabase!));
const search = async (filters: Filters, page: number) =>
  (await open()).search(filters, page);

const cachedFacets = unstable_cache(async () => (await open()).facets, ["facets"], fresh);
const cachedHome = unstable_cache(async () => homePicks(await open()), ["home"], fresh);
const cachedExplore = unstable_cache(() => search(emptyFilters, 1), ["explore"], fresh);

// Undefined when the database is missing, slow or failing: the browser then loads it.
async function soon<T>(load: () => Promise<T>): Promise<T | undefined> {
  if (!supabase) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), patience);
  });
  try {
    return await Promise.race([load(), tooLate]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export const firstFacets = () => soon(cachedFacets);
export const firstHome = () => soon(cachedHome);
// Only the plain page is cached. Visitors can type any filter, so those would pile up.
export const firstResults = (filters: Filters, page: number) =>
  soon(
    exploreHref(filters, page) === exploreHref()
      ? cachedExplore
      : () => search(filters, page),
  );
