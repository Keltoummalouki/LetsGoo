import { send, type Problem } from "./api.ts";
import type { Proposal, RequestStatus } from "./business.ts";
import type { Deal } from "./data.ts";
import { casablancaDate } from "./deal-schedule.ts";

export type Area = { name: string; city: string };
export type Owner = {
  id: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
  suspended: boolean;
  // The last day of premium.
  premium_until: string | null;
  // The last day that we sent a reminder about.
  premium_reminded_for: string | null;
  // Set when they manage their places themselves.
  user_id: string | null;
  created_at: string;
};
// One line of an owner's premium history.
export type PremiumChange = {
  id: string;
  // null switched it off.
  until: string | null;
  paid: number | null;
  created_at: string;
  changed_by: string | null;
};
// Someone asks to manage a place.
export type PlaceRequest = {
  id: string;
  place_id: string | null;
  // Only for places that were not listed.
  proposal: Proposal | null;
  email: string;
  business_name: string;
  phone: string;
  proof: string;
  status: RequestStatus;
  answer: string;
  created_at: string;
};
export { defaultCity } from "./data.ts";

export function adminHref(section: string, params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams({ section });
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return `/admin?${query}`;
}
export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}
export type DealState = "live" | "scheduled" | "ended";
export function dealState(deal: Deal, now = new Date()): DealState {
  const today = casablancaDate(now);
  if (deal.expires_at < today) return "ended";
  return deal.starts_on && deal.starts_on > today ? "scheduled" : "live";
}

const renewalDays = 30;
export type PremiumState = "never" | "on" | "ending" | "ended";
export function premiumState(until: string | null, now = new Date()): PremiumState {
  if (!until) return "never";
  if (until < casablancaDate(now)) return "ended";
  const soon = new Date(now.getTime() + renewalDays * 86_400_000);
  return until <= casablancaDate(soon) ? "ending" : "on";
}

// Changes one of the dashboard's lists. A row is named by its id, or by its name.
export const desk = (list: string) => {
  const path = (row: Record<string, string>) => `/admin/${list}?${new URLSearchParams(row)}`;
  return {
    create: (values: unknown) => send("POST", `/admin/${list}`, values),
    update: (row: Record<string, string>, values: unknown) => send("PATCH", path(row), values),
    remove: (row: Record<string, string>) => send("DELETE", path(row)),
  };
};
export function errorText({ code, message, fields }: Problem) {
  if (code === "in_use") return "This is still in use. Move or remove what depends on it first.";
  if (code === "already_exists") return "That name or link is already used.";
  if (code === "signed_out" || code === "not_allowed")
    return "This account is not allowed to do that. Sign in again as an administrator.";
  const [field] = Object.entries(fields ?? {});
  return field ? `${field[0].replaceAll("_", " ")}: ${field[1]}` : message;
}
