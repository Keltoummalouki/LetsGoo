import "server-only";
import {
  and,
  arrayContains,
  arrayOverlaps,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  like,
  lte,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { casablancaDate } from "@/lib/deal-schedule";
import { pageSize, searchWords } from "@/lib/discovery";
import { getDb } from "../db/client";
import {
  bookingOffers,
  deals,
  owners,
  passPlans,
  placeCards as cards,
  places,
  reviews,
} from "../db/schema";
import { notFound } from "../errors";

// Visitors only reach places through place_cards, which leaves out drafts and
// the places of suspended owners. Never read the places table without it here.

export const reviewsPerPage = 10;
const company = ["Friends", "Family", "Couple"];
const cardColumns = {
  id: cards.id,
  slug: cards.slug,
  name: cards.name,
  category: cards.category,
  neighborhood: cards.neighborhood,
  city: cards.city,
  address: cards.address,
  price: cards.price,
  image: cards.image,
  activities: cards.activities,
  review_count: cards.review_count,
  rating: cards.rating,
  premium: cards.premium,
};
// "École" belongs beside "ecole", whatever the database's own language is.
const byName = sql`${cards.name} collate "und-x-icu"`;

const text = z.string().max(200).default("");
const number = z
  .string()
  .default("")
  .refine((value) => !value || Number(value) >= 0, "Enter a number.");
export const searchSchema = z.object({
  q: text,
  category: text,
  city: text,
  area: text,
  group: text,
  budget: number,
  entry: z.enum(["", "free", "paid"]).default(""),
  setting: z.enum(["", "indoor", "outdoor"]).default(""),
  kids: text,
  rating: number,
  sort: text,
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  size: z.coerce.number().int().min(1).max(50).default(pageSize),
  // Only outings that suit more than one person.
  together: z.stringbool().default(false),
});
export type Search = z.infer<typeof searchSchema>;

export async function facets() {
  return getDb()
    .select({
      city: cards.city,
      neighborhood: cards.neighborhood,
      category: cards.category,
      places: count(),
    })
    .from(cards)
    .groupBy(cards.city, cards.neighborhood, cards.category)
    .orderBy(cards.city, cards.neighborhood, cards.category);
}

export async function search(f: Search) {
  const db = getDb();
  const conditions: (SQL | undefined | "")[] = [
    f.city && eq(cards.city, f.city),
    f.area && eq(cards.neighborhood, f.area),
    f.category && eq(cards.category, f.category),
    f.group && arrayContains(cards.audience, [f.group]),
    f.together ? arrayOverlaps(cards.audience, company) : undefined,
    f.budget && lte(cards.price, Number(f.budget)),
    f.entry && (f.entry === "free" ? eq(cards.price, 0) : gt(cards.price, 0)),
    f.setting && eq(cards.outdoor, f.setting === "outdoor"),
    f.kids && eq(cards.kid_friendly, true),
    f.rating && gte(cards.rating, Number(f.rating)),
    ...searchWords(f.q).map((word) =>
      like(cards.search_text, `%${word.replace(/[\\%_]/g, "\\$&")}%`),
    ),
  ];
  const where = and(...conditions.map((condition) => condition || undefined));
  const [{ total }] = await db.select({ total: count() }).from(cards).where(where);
  // Pages past the end, as in an old shared link, show the last page.
  const pages = Math.max(1, Math.ceil(total / f.size));
  const page = Math.min(f.page, pages);
  const start = (page - 1) * f.size;
  const order: SQL[] = [];
  // Businesses pay for this, and the page says so. Any order that people choose stays as it says.
  if (!f.sort)
    order.push(
      desc(cards.premium),
      // A new shuffle every day gives each of them its turn at the top. Within a day it stays
      // the same, so that going through the pages skips nobody.
      sql`case when ${cards.premium} then md5(${cards.id}::text || ${casablancaDate()}::text) end`,
    );
  if (f.sort === "popular")
    order.push(desc(cards.review_count), sql`${cards.rating} desc nulls last`);
  // Places without a confirmed price go last.
  if (f.sort === "price") order.push(sql`${cards.price} asc nulls last`);
  const items = await db
    .select(cardColumns)
    .from(cards)
    .where(where)
    .orderBy(...order, byName, cards.id)
    .limit(f.size)
    .offset(start);
  return { items, total, page, pages, start };
}

export const idsSchema = z
  .string()
  .transform((value) => value.split(",").filter(Boolean))
  .pipe(z.array(z.uuid()).max(100));
export async function cardsById(ids: string[]) {
  if (!ids.length) return [];
  return getDb().select(cardColumns).from(cards).where(inArray(cards.id, ids)).orderBy(byName);
}
// What planning and spinning need to choose a place.
export async function candidates() {
  return getDb()
    .select({
      ...cardColumns,
      audience: cards.audience,
      kid_friendly: cards.kid_friendly,
      transport: cards.transport,
      parking: cards.parking,
      franchise: cards.franchise,
    })
    .from(cards)
    .orderBy(cards.id);
}

const liveToday = () => {
  const today = casablancaDate();
  return and(
    gte(deals.expires_at, today),
    sql`(${deals.starts_on} is null or ${deals.starts_on} <= ${today})`,
    sql`(${deals.weekdays} is null or extract(isodow from ${today}::date) = any(${deals.weekdays}))`,
  );
};
export async function offers() {
  return getDb()
    .select({ deal: deals, place: cardColumns })
    .from(deals)
    .innerJoin(cards, eq(cards.id, deals.place_id))
    .where(liveToday())
    .orderBy(deals.expires_at, deals.id);
}

export async function slugs() {
  const rows = await getDb().select({ slug: cards.slug }).from(cards).orderBy(cards.slug);
  return rows.map((row) => row.slug);
}
export async function placeBySlug(slug: string) {
  const db = getDb();
  const [found] = await db
    .select({
      place: places,
      review_count: cards.review_count,
      rating: cards.rating,
      franchise: cards.franchise,
      premium: cards.premium,
      managed: sql<boolean>`${owners.user_id} is not null`,
    })
    .from(cards)
    .innerJoin(places, eq(places.id, cards.id))
    .leftJoin(owners, eq(owners.id, places.owner_id))
    .where(eq(cards.slug, slug));
  if (!found) throw notFound("Place");
  // Who owns a place is private. Whether its business manages the page is not.
  const { owner_id: _owner, ...place } = found.place;
  void _owner;
  const [current, bookable, passes, branches] = await Promise.all([
    db
      .select()
      .from(deals)
      .where(and(eq(deals.place_id, place.id), liveToday()))
      .orderBy(deals.expires_at, deals.id),
    found.managed
      ? db
          .select({
            id: bookingOffers.id,
            name: bookingOffers.name,
            description: bookingOffers.description,
            price_per: bookingOffers.price_per,
            capacity: bookingOffers.capacity,
            max_people: bookingOffers.max_people,
            rates: bookingOffers.rates,
          })
          .from(bookingOffers)
          .where(and(eq(bookingOffers.place_id, place.id), eq(bookingOffers.active, true)))
          .orderBy(bookingOffers.created_at, bookingOffers.id)
      : [],
    found.managed
      ? db
          .select({
            id: passPlans.id,
            name: passPlans.name,
            description: passPlans.description,
            price: passPlans.price,
            entries: passPlans.entries,
            days: passPlans.days,
          })
          .from(passPlans)
          .where(and(eq(passPlans.place_id, place.id), eq(passPlans.active, true)))
          .orderBy(passPlans.created_at, passPlans.id)
      : [],
    found.franchise
      ? db
          .select(cardColumns)
          .from(cards)
          .where(and(eq(cards.franchise, found.franchise), ne(cards.id, place.id)))
          .orderBy(byName)
          .limit(50)
      : [],
  ]);
  return {
    place,
    review_count: found.review_count,
    rating: found.rating,
    premium: found.premium,
    managed: found.managed,
    deals: current,
    bookable,
    passes,
    branches,
  };
}

export const reviewsQuery = z.object({
  place: z.uuid(),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
export async function placeReviews({ place, offset }: z.infer<typeof reviewsQuery>) {
  // One extra row tells whether there are more.
  const found = await getDb()
    .select({
      // Who wrote it stays private unless they chose a public name.
      id: reviews.id,
      place_id: reviews.place_id,
      rating: reviews.rating,
      body: reviews.body,
      display_name: reviews.display_name,
      created_at: reviews.created_at,
    })
    .from(reviews)
    .innerJoin(cards, eq(cards.id, reviews.place_id))
    .where(and(eq(reviews.place_id, place), eq(reviews.status, "published")))
    .orderBy(desc(reviews.created_at), asc(reviews.id))
    .limit(reviewsPerPage + 1)
    .offset(offset);
  return { items: found.slice(0, reviewsPerPage), more: found.length > reviewsPerPage };
}
