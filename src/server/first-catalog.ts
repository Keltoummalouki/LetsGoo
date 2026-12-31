import "server-only";
import type { Catalog, Facet, Offer, PlaceDetails } from "@/lib/catalog";
import { emptyFilters } from "@/lib/discovery";
import type { Place } from "@/lib/data";
import { AppError } from "./errors";
import * as catalog from "./services/catalog";

// The same answers as the API gives the browser, where dates are text.
const asSent = <T>(value: unknown) => JSON.parse(JSON.stringify(value)) as T;

type Reads = Pick<Catalog, "search" | "offers"> & { facets(): Promise<Facet[]> };
// What the server needs to put places in the first HTML.
export const firstCatalog: Reads = {
  facets: catalog.facets,
  search: (filters = emptyFilters, page = 1, { size, together } = {}) =>
    catalog.search({
      ...catalog.searchSchema.parse({ ...filters, page, ...(size && { size }) }),
      together: !!together,
    }),
  offers: async () => asSent<Offer[]>(await catalog.offers()),
};
// null: no such place. undefined: we could not tell, so the browser decides.
export async function firstPlace(slug: string): Promise<Place | null | undefined> {
  try {
    return asSent<PlaceDetails>(await catalog.placeBySlug(slug)).place;
  } catch (error) {
    return error instanceof AppError && error.status === 404 ? null : undefined;
  }
}
