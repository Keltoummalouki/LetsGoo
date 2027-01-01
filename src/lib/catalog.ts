import { get, send } from "./api.ts";
import type { BookableOffer } from "./booking.ts";
import { defaultCity, type Deal, type Place, type Review } from "./data.ts";
import type { Plan } from "./ticket.ts";
import { availableToday } from "./deal-schedule.ts";
import {
  emptyFilters,
  filterPlaces,
  pageSize,
  paginate,
  ratingsByPlace,
  type Filters,
  type Rating,
} from "./discovery.ts";

// What a card shows. The full place only loads on its own page.
export type Card = Pick<
  Place,
  | "id"
  | "slug"
  | "name"
  | "category"
  | "neighborhood"
  | "address"
  | "price"
  | "image"
  | "activities"
> & {
  city: string;
  review_count: number;
  rating: number | null;
  // Its business pays to come first.
  premium: boolean;
};
// What planning and spinning need to choose a place.
export type Candidate = Card &
  Pick<Place, "audience" | "kid_friendly" | "transport" | "parking"> & {
    franchise: string | null;
  };
export type Facet = {
  city: string;
  neighborhood: string;
  category: string;
  places: number;
};
export type Offer = { deal: Deal; place: Card };
export type OwnReview = { review: Review; place: Pick<Card, "id" | "slug" | "name"> };
export type Results = {
  items: Card[];
  total: number;
  page: number;
  pages: number;
  start: number;
};
export type PlaceDetails = {
  place: Place;
  review_count: number;
  rating: number | null;
  premium: boolean;
  // Its business looks after the page.
  managed: boolean;
  deals: Deal[];
  // What people can book here, on LetsGoo.
  bookable: BookableOffer[];
  passes: Plan[];
  branches: Card[];
};
type SearchOptions = {
  size?: number;
  // Only outings that suit more than one person.
  together?: boolean;
};
export interface Catalog {
  facets: Facet[];
  search(filters: Filters, page?: number, options?: SearchOptions): Promise<Results>;
  cards(ids: string[]): Promise<Card[]>;
  candidates(): Promise<Candidate[]>;
  offers(): Promise<Offer[]>;
  place(slug: string): Promise<PlaceDetails | null>;
  reviews(placeId: string, offset: number): Promise<{ items: Review[]; more: boolean }>;
  // The signed-in member's own reviews, whatever their status.
  ownReview(placeId: string): Promise<Review | null>;
  ownReviews(): Promise<OwnReview[]>;
}

export const reviewsPerPage = 10;
const company = ["Friends", "Family", "Couple"];
const brand = (place: Place) => place.visit?.franchise?.trim().toLowerCase();
// The API takes at most this many ids at once.
const batchSize = 100;

export function liveCatalog(facets: Facet[]): Catalog {
  return {
    facets,
    search(filters, page = 1, { size = pageSize, together = false } = {}) {
      const asked = Object.entries(filters).filter(([, value]) => value);
      return get("/places", {
        ...Object.fromEntries(asked),
        page: String(page),
        size: String(size),
        ...(together && { together: "true" }),
      });
    },
    async cards(ids) {
      const batches: string[][] = [];
      for (let i = 0; i < ids.length; i += batchSize) batches.push(ids.slice(i, i + batchSize));
      const found = await Promise.all(
        batches.map((batch) => get<Card[]>("/cards", { ids: batch.join() })),
      );
      return found.flat();
    },
    candidates: () => get("/candidates"),
    offers: () => get("/deals"),
    async place(slug) {
      const { data, error } = await send<PlaceDetails>(
        "GET",
        `/places/${encodeURIComponent(slug)}`,
      );
      if (error?.code === "not_found") return null;
      if (error) throw new Error(error.message);
      return data;
    },
    reviews: (placeId, offset) => get("/reviews", { place: placeId, offset: String(offset) }),
    async ownReview(placeId) {
      const [own] = await get<OwnReview[]>("/me/reviews", { place: placeId });
      return own?.review ?? null;
    },
    ownReviews: () => get("/me/reviews"),
  };
}
export const openCatalog = async () => liveCatalog(await get<Facet[]>("/facets"));

// Answers from lists already in memory: the samples, shown when the server cannot be reached.
export function localCatalog(all: Place[], reviews: Review[] = [], deals: Deal[] = []): Catalog {
  const places = all.filter((place) => place.published);
  const ratings = ratingsByPlace(reviews);
  const card = (place: Place): Card => {
    const rating: Rating | undefined = ratings.get(place.id);
    const { id, slug, name, category, neighborhood, address, price, image, activities } = place;
    return {
      id,
      slug,
      name,
      category,
      neighborhood,
      address,
      price,
      image,
      activities,
      city: place.city ?? defaultCity,
      review_count: rating?.count ?? 0,
      rating: rating?.average ?? null,
      premium: false,
    };
  };
  const live = deals.filter((deal) => availableToday(deal));
  const forPlace = (placeId: string) => reviews.filter((review) => review.place_id === placeId);
  return {
    facets: facetsOf(places),
    async search(filters, page = 1, { size = pageSize, together = false } = {}) {
      const found = filterPlaces(places, ratings, filters).filter(
        (place) => !together || company.some((a) => place.audience.includes(a)),
      );
      const { items, ...position } = paginate(found, page, size);
      return { items: items.map(card), total: found.length, ...position };
    },
    cards: async (ids) => places.filter((place) => ids.includes(place.id)).map(card),
    candidates: async () =>
      places.map((place) => ({
        ...card(place),
        audience: place.audience,
        kid_friendly: place.kid_friendly,
        transport: place.transport,
        parking: place.parking,
        franchise: brand(place) || null,
      })),
    offers: async () => withPlaces(live, places.map(card)),
    async place(slug) {
      const place = places.find((p) => p.slug === slug);
      if (!place) return null;
      const { review_count, rating } = card(place);
      const franchise = brand(place);
      return {
        place,
        review_count,
        rating,
        premium: false,
        managed: false,
        bookable: [],
        passes: [],
        deals: live.filter((deal) => deal.place_id === place.id),
        branches: places
          .filter((p) => franchise && p.id !== place.id && brand(p) === franchise)
          .map(card),
      };
    },
    async reviews(placeId, offset) {
      const found = forPlace(placeId);
      const end = offset + reviewsPerPage;
      return { items: found.slice(offset, end), more: found.length > end };
    },
    ownReview: async () => null,
    ownReviews: async () => [],
  };
}

function withPlaces(deals: Deal[], places: Card[]): Offer[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  return deals.flatMap((deal) => {
    const place = byId.get(deal.place_id);
    return place ? [{ deal, place }] : [];
  });
}
function facetsOf(places: Place[]): Facet[] {
  const found = new Map<string, Facet>();
  for (const { city = defaultCity, neighborhood, category } of places) {
    const key = JSON.stringify([city, neighborhood, category]);
    const facet = found.get(key) ?? { city, neighborhood, category, places: 0 };
    facet.places += 1;
    found.set(key, facet);
  }
  return [...found.values()];
}

// The home page never shows the same place as both popular and a pick.
export async function homePicks(catalog: Pick<Catalog, "search" | "offers">) {
  const popularFirst = { ...emptyFilters, sort: "popular" };
  const [popular, social, free, offers] = await Promise.all([
    catalog.search(popularFirst, 1, { size: 3 }),
    catalog.search(popularFirst, 1, { size: 7, together: true }),
    catalog.search({ ...popularFirst, entry: "free" }, 1, { size: 5 }),
    catalog.offers(),
  ]);
  const taken = new Set(popular.items.map((place) => place.id));
  const others = (items: Card[], count: number) =>
    items.filter((place) => !taken.has(place.id)).slice(0, count);
  return {
    popular: popular.items,
    weekend: others(social.items, 4),
    free: others(free.items, 2),
    offers: offers.slice(0, 2),
  };
}
