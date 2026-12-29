import type { Deal, Place, Review } from "./data";

export type Filters = {
  q: string;
  category: string;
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
export function exploreHref(filters: Partial<Filters> = {}) {
  const params = new URLSearchParams();
  for (const key of filterKeys) if (filters[key]) params.set(key, filters[key]);
  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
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

export function filterPlaces(
  places: Place[],
  ratings: Map<string, Rating>,
  f: Filters,
) {
  const query = f.q.trim().toLowerCase();
  const result = places.filter(
    (p) =>
      p.published &&
      (!f.category || p.category === f.category) &&
      (!query ||
        `${p.name} ${p.description} ${p.activities} ${p.neighborhood} ${p.category}`
          .toLowerCase()
          .includes(query)) &&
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
