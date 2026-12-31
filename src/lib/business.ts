import type { Problem } from "./api.ts";
import type { BookableOffer, Schedule } from "./booking.ts";
import type { Place } from "./data.ts";

export type RequestStatus = "pending" | "approved" | "refused";
export type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  suspended: boolean;
};
export type OwnRequest = {
  id: string;
  name: string;
  // Only for pages that visitors can open.
  slug: string | null;
  isNew: boolean;
  status: RequestStatus;
  answer: string;
  created_at: string;
};
export type Business = {
  owner: Profile | null;
  places: Place[];
  requests: OwnRequest[];
};
export type OwnOffer = BookableOffer & {
  place_id: string;
  // null follows the opening hours of the place.
  schedule: Schedule | null;
  step_minutes: number;
  notice_minutes: number;
  active: boolean;
  // Bookings still to come.
  coming: number;
};
export type OwnOffers = { offers: OwnOffer[]; closures: { place_id: string; day: string }[] };
export type Choices = { categories: string[]; areas: { city: string; name: string }[] };

export function businessHref(params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size ? `/business?${query}` : "/business";
}
export function explain({ message, fields }: Problem) {
  const [field] = Object.entries(fields ?? {});
  // An empty name means the values do not go together.
  return !field ? message : field[0] ? `${field[0].replaceAll("_", " ")}: ${field[1]}` : field[1];
}
// What the server lets owners change. The rest of the page belongs to administrators.
const editable = [
  "description",
  "price",
  "image",
  "address",
  "tips",
  "audience",
  "outdoor",
  "kid_friendly",
  "website",
  "phone",
  "activities",
] as const satisfies (keyof Place)[];
export function ownerChanges(place: Omit<Place, "id">) {
  const { franchise: _brand, ...visit } = place.visit ?? {};
  void _brand;
  return {
    ...Object.fromEntries(editable.map((key) => [key, place[key]])),
    // Hours, parking and transport are written from this.
    ...(place.visit && { visit }),
  };
}
