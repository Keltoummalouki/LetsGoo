import type { SupabaseClient } from "@supabase/supabase-js";
import { isOutdated } from "./admin.ts";
import { defaultCity, type Deal, type Place, type Review } from "./data.ts";
import { availableToday, casablancaDate } from "./deal-schedule.ts";
import {
  emptyFilters,
  filterPlaces,
  pageSize,
  paginate,
  ratingsByPlace,
  searchWords,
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
> & { city: string; review_count: number; rating: number | null };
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
export type OwnReview = { review: Review; place: Card };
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
  deals: Deal[];
  branches: Card[];
};
type SearchOptions = {
  size?: number;
  // Only outings that suit more than one person.
  together?: boolean;
};
export interface Catalog {
  facets: Facet[];
  // False until the reviews migration has been run.
  moderated: boolean;
  search(filters: Filters, page?: number, options?: SearchOptions): Promise<Results>;
  cards(ids: string[]): Promise<Card[]>;
  candidates(): Promise<Candidate[]>;
  offers(): Promise<Offer[]>;
  place(slug: string): Promise<PlaceDetails | null>;
  reviews(placeId: string, offset: number): Promise<{ items: Review[]; more: boolean }>;
  ownReview(placeId: string, userId: string): Promise<Review | null>;
  // Someone's latest reviews, whatever their status.
  ownReviews(userId: string): Promise<OwnReview[]>;
}

export const reviewsPerPage = 10;
const latestReviews = 5;
const company = ["Friends", "Family", "Couple"];
const cardColumns =
  "id,slug,name,category,neighborhood,city,address,price,image,activities,review_count,rating";
const brand = (place: Place) => place.visit?.franchise?.trim().toLowerCase();

type Reply<T> = PromiseLike<{
  data: T | null;
  error: { code?: string; message: string } | null;
}>;
async function rows<T>(reply: Reply<T>) {
  const { data, error } = await reply;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}
// The API returns at most 1000 rows at a time.
export async function allRows<T>(query: (from: number, to: number) => Reply<T[]>) {
  const found: T[] = [];
  for (;;) {
    const batch = await rows(query(found.length, found.length + 999));
    found.push(...batch);
    if (batch.length < 1000) return found;
  }
}

export function liveCatalog(client: SupabaseClient, facets: Facet[]): Catalog {
  const cards = async (ids: string[]) => {
    const batches: string[][] = [];
    // Ids travel in the URL, which has a length limit.
    for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
    const found = await Promise.all(
      batches.map((batch) =>
        rows<Card[]>(
          client.from("place_cards").select(cardColumns).in("id", batch).order("name"),
        ),
      ),
    );
    return found.flat();
  };
  const activeDeals = (placeId?: string) =>
    allRows<Deal>((from, to) => {
      const query = client
        .from("deals")
        .select("*")
        .gte("expires_at", casablancaDate());
      return (placeId ? query.eq("place_id", placeId) : query)
        .order("expires_at")
        .order("id")
        .range(from, to);
    }).then((deals) => deals.filter((deal) => availableToday(deal)));

  return {
    facets,
    moderated: true,
    cards,
    async search(f, page = 1, { size = pageSize, together = false } = {}) {
      const matching = (columns: string, head = false) => {
        let q = client.from("place_cards").select(columns, { count: "exact", head });
        if (f.city) q = q.eq("city", f.city);
        if (f.area) q = q.eq("neighborhood", f.area);
        if (f.category) q = q.eq("category", f.category);
        if (f.group) q = q.contains("audience", [f.group]);
        if (together) q = q.overlaps("audience", company);
        if (f.budget) q = q.lte("price", Number(f.budget));
        if (f.entry) q = f.entry === "free" ? q.eq("price", 0) : q.gt("price", 0);
        if (f.setting) q = q.eq("outdoor", f.setting === "outdoor");
        if (f.kids) q = q.eq("kid_friendly", true);
        if (f.rating) q = q.gte("rating", Number(f.rating));
        for (const word of searchWords(f.q))
          q = q.like("search_text", `%${word.replace(/[\\%_]/g, "\\$&").replace(/\*/g, "")}%`);
        return q;
      };
      const fetchPage = (n: number) => {
        let q = matching(cardColumns);
        if (f.sort === "popular")
          q = q
            .order("review_count", { ascending: false })
            .order("rating", { ascending: false, nullsFirst: false });
        // Places without a confirmed price go last.
        if (f.sort === "price") q = q.order("price", { nullsFirst: false });
        return q
          .order("name")
          .order("id")
          .range((n - 1) * size, n * size - 1);
      };
      let shown = page;
      let reply = await fetchPage(shown);
      // Pages past the end, as in an old shared link, show the last page.
      if (reply.error?.code === "PGRST103") {
        const { count } = await matching("id", true);
        shown = Math.max(1, Math.ceil((count ?? 0) / size));
        reply = await fetchPage(shown);
      }
      const items = (await rows(Promise.resolve(reply))) as unknown as Card[];
      const total = reply.count ?? 0;
      return {
        items,
        total,
        page: shown,
        pages: Math.max(1, Math.ceil(total / size)),
        start: (shown - 1) * size,
      };
    },
    async candidates() {
      type Travel = Pick<Place, "id" | "transport" | "parking">;
      const [found, travel] = await Promise.all([
        allRows<Omit<Candidate, "transport" | "parking">>((from, to) =>
          client
            .from("place_cards")
            .select(cardColumns + ",audience,kid_friendly,franchise")
            .order("id")
            .range(from, to)
            .overrideTypes<Omit<Candidate, "transport" | "parking">[], { merge: false }>(),
        ),
        // The card view leaves these two out.
        allRows<Travel>((from, to) =>
          client
            .from("places")
            .select("id,transport,parking")
            .eq("published", true)
            .order("id")
            .range(from, to),
        ),
      ]);
      const byId = new Map(travel.map((place) => [place.id, place]));
      return found.map((place) => ({
        ...place,
        transport: byId.get(place.id)?.transport ?? "",
        parking: byId.get(place.id)?.parking ?? "",
      }));
    },
    async offers() {
      const deals = await activeDeals();
      const places = await cards([...new Set(deals.map((deal) => deal.place_id))]);
      return withPlaces(deals, places);
    },
    async place(slug) {
      const place = await rows<Place | null>(
        client
          .from("places")
          .select("*")
          .eq("slug", slug)
          .eq("published", true)
          .maybeSingle(),
      );
      if (!place) return null;
      const franchise = brand(place);
      const [[card], deals, branches] = await Promise.all([
        cards([place.id]),
        activeDeals(place.id),
        franchise
          ? rows<Card[]>(
              client
                .from("place_cards")
                .select(cardColumns)
                .eq("franchise", franchise)
                .neq("id", place.id)
                .order("name")
                .limit(50),
            )
          : [],
      ]);
      return {
        place,
        review_count: card?.review_count ?? 0,
        rating: card?.rating ?? null,
        deals,
        branches,
      };
    },
    async reviews(placeId, offset) {
      // One extra row tells whether there are more.
      const found = await rows<Review[]>(
        client
          .from("reviews")
          .select("*")
          .eq("place_id", placeId)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .order("id")
          .range(offset, offset + reviewsPerPage),
      );
      return {
        items: found.slice(0, reviewsPerPage),
        more: found.length > reviewsPerPage,
      };
    },
    ownReview: (placeId, userId) =>
      rows<Review | null>(
        client
          .from("reviews")
          .select("*")
          .eq("place_id", placeId)
          .eq("user_id", userId)
          .maybeSingle(),
      ),
    async ownReviews(userId) {
      const found = await rows<Review[]>(
        client
          .from("reviews")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(latestReviews),
      );
      return reviewed(found, await cards(found.map((review) => review.place_id)));
    },
  };
}

// Answers from lists already in memory: the samples, or a database without the new views.
export function localCatalog(
  all: Place[],
  reviews: Review[] = [],
  deals: Deal[] = [],
): Catalog {
  const places = all.filter((place) => place.published);
  const ratings = ratingsByPlace(reviews);
  const card = (place: Place): Card => {
    const rating: Rating | undefined = ratings.get(place.id);
    const { id, slug, name, category, neighborhood, address, price, image, activities } = place;
    return {
      id, slug, name, category, neighborhood, address, price, image, activities,
      city: place.city ?? defaultCity,
      review_count: rating?.count ?? 0,
      rating: rating?.average ?? null,
    };
  };
  const live = deals.filter((deal) => availableToday(deal));
  const forPlace = (placeId: string) =>
    reviews.filter((review) => review.place_id === placeId);
  return {
    facets: facetsOf(places),
    moderated: false,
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
    ownReview: async (placeId, userId) =>
      forPlace(placeId).find((review) => review.user_id === userId) ?? null,
    ownReviews: async (userId) =>
      reviewed(
        reviews.filter((review) => review.user_id === userId),
        places.map(card),
      ).slice(0, latestReviews),
  };
}

function reviewed(reviews: Review[], places: Card[]): OwnReview[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  return reviews.flatMap((review) => {
    const place = byId.get(review.place_id);
    return place ? [{ review, place }] : [];
  });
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

export async function openCatalog(client: SupabaseClient): Promise<Catalog> {
  try {
    const facets = await allRows<Facet>((from, to) =>
      client
        .from("place_facets")
        .select("*")
        .order("city")
        .order("neighborhood")
        .order("category")
        .range(from, to),
    );
    return liveCatalog(client, facets);
  } catch (error) {
    if (!isOutdated(error as { code?: string; message: string })) throw error;
  }
  // The migration has not been run yet, so load everything as before.
  const list = <T>(table: string, order: string, ascending = true) =>
    allRows<T>((from, to) =>
      client.from(table).select("*").order(order, { ascending }).order("id").range(from, to),
    );
  const [places, reviews, deals] = await Promise.all([
    list<Place>("places", "name"),
    list<Review>("reviews", "created_at", false),
    list<Deal>("deals", "expires_at"),
  ]);
  return localCatalog(places, reviews, deals);
}

// The home page never shows the same place as both popular and a pick.
export async function homePicks(catalog: Catalog) {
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
