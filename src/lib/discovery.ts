import { defaultCity, type Deal, type Place, type Review } from "./data.ts";

export type Filters = {
  q: string;
  category: string;
  city: string;
  area: string;
  group: string;
  budget: string;
  entry: string;
  setting: string;
  kids: string;
  rating: string;
  sort: string;
};
export const emptyFilters: Filters = {
  q: "",
  category: "",
  city: "",
  area: "",
  group: "",
  budget: "",
  entry: "",
  setting: "",
  kids: "",
  rating: "",
  sort: "",
};
export const filterKeys = Object.keys(emptyFilters) as (keyof Filters)[];

// Filters live in the URL so searches can be shared and survive the back button.
export function readFilters(params: { get(name: string): string | null }) {
  const filters = { ...emptyFilters };
  for (const key of filterKeys) filters[key] = params.get(key) ?? "";
  return filters;
}
// The page sits outside the filters, so any filter change starts again at page 1.
export function exploreHref(filters: Partial<Filters> = {}, page = 1) {
  const params = new URLSearchParams();
  for (const key of filterKeys) if (filters[key]) params.set(key, filters[key]);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
}

// Divides evenly into the two- and three-column grids.
export const pageSize = 12;

export function readPage(params: { get(name: string): string | null }) {
  const page = Number(params.get("page"));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
// Pages past the end, as in an old shared link, show the last page.
export function paginate<T>(items: T[], requested: number, size = pageSize) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(requested, pages);
  const start = (page - 1) * size;
  return { page, pages, start, items: items.slice(start, start + size) };
}
// First, last and the pages around the current one. null marks a gap.
export function pageNumbers(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(page - 1, pages - 4));
  const to = Math.min(pages - 1, Math.max(page + 1, 5));
  const middle = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [
    1,
    ...(from > 2 ? [null] : []),
    ...middle,
    ...(to < pages - 1 ? [null] : []),
    pages,
  ];
}

export type Rating = { average: number; count: number };
export function ratingsByPlace(reviews: Review[]) {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const review of reviews) {
    const total = totals.get(review.place_id) ?? { sum: 0, count: 0 };
    total.sum += review.rating;
    total.count += 1;
    totals.set(review.place_id, total);
  }
  return new Map<string, Rating>(
    [...totals].map(([id, { sum, count }]) => [
      id,
      { average: sum / count, count },
    ]),
  );
}

// Most reviewed first, then best rated. Unreviewed places keep catalog order.
export function byPopularity(places: Place[], ratings: Map<string, Rating>) {
  return [...places].sort((a, b) => {
    const first = ratings.get(a.id);
    const second = ratings.get(b.id);
    return (
      (second?.count ?? 0) - (first?.count ?? 0) ||
      (second?.average ?? 0) - (first?.average ?? 0)
    );
  });
}

// Accents, capitals, hyphens and apostrophes never decide a match.
function plain(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/['’‘-]/g, " ");
}
export const searchWords = (search: string) =>
  plain(search).split(/\s+/).filter(Boolean);
// Every word must appear somewhere, in any order.
export function matches(
  search: string,
  ...fields: (string | null | undefined)[]
) {
  const text = plain(fields.filter(Boolean).join(" "));
  return searchWords(search).every((word) => text.includes(word));
}

export function filterPlaces(
  places: Place[],
  ratings: Map<string, Rating>,
  f: Filters,
) {
  const result = places.filter(
    (p) =>
      p.published &&
      (!f.category || p.category === f.category) &&
      matches(
        f.q,
        p.name,
        p.description,
        p.activities,
        p.neighborhood,
        p.city,
        p.category,
      ) &&
      (!f.city || (p.city ?? defaultCity) === f.city) &&
      (!f.area || p.neighborhood === f.area) &&
      (!f.group || p.audience.includes(f.group)) &&
      (!f.budget || (p.price !== null && p.price <= Number(f.budget))) &&
      (!f.entry || (f.entry === "free" ? p.price === 0 : (p.price ?? 0) > 0)) &&
      (!f.setting || (f.setting === "outdoor") === p.outdoor) &&
      (!f.kids || p.kid_friendly) &&
      (!f.rating || (ratings.get(p.id)?.average ?? 0) >= Number(f.rating)),
  );
  if (f.sort === "popular") return byPopularity(result, ratings);
  // Places without a confirmed price go last.
  if (f.sort === "price")
    return result.sort(
      (a, b) =>
        Number(a.price === null) - Number(b.price === null) ||
        (a.price ?? 0) - (b.price ?? 0),
    );
  if (f.sort === "name")
    return result.sort((a, b) => a.name.localeCompare(b.name));
  return result;
}

// Only show a percentage the offer itself states.
export function dealBadge(deal: Deal) {
  const percent = deal.title.match(/\b(\d{1,2})\s?%/);
  return percent ? `-${percent[1]}%` : "Offer";
}
export function untilDate(date: string, now = new Date()) {
  const end = new Date(`${date.slice(0, 10)}T12:00:00Z`);
  return end.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    // Name the year when the offer runs past this one.
    year: end.getUTCFullYear() === now.getUTCFullYear() ? undefined : "numeric",
    timeZone: "UTC",
  });
}
