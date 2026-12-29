import type { Deal } from "./data";

export type Area = { name: string; city: string };
export type Owner = {
  id: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
  suspended: boolean;
  created_at: string;
};
export const defaultCity = "Casablanca";
export const migrationFile = "20261229000000_admin_dashboard.sql";

export function adminHref(
  section: string,
  params: Record<string, string | undefined> = {},
) {
  const query = new URLSearchParams({ section });
  for (const [key, value] of Object.entries(params))
    if (value) query.set(key, value);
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
export function matches(
  search: string,
  ...fields: (string | null | undefined)[]
) {
  const plain = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  return plain(fields.filter(Boolean).join(" ")).includes(plain(search.trim()));
}
export type DealState = "live" | "scheduled" | "ended";
export function dealState(deal: Deal, now = new Date()): DealState {
  const today = now.toLocaleDateString("en-CA", {
    timeZone: "Africa/Casablanca",
  });
  if (deal.expires_at < today) return "ended";
  return deal.starts_on && deal.starts_on > today ? "scheduled" : "live";
}

type DatabaseError = { code?: string; message: string };
const outdated = [
  "PGRST202",
  "PGRST204",
  "PGRST205",
  "42P01",
  "42703",
  "42883",
];
export const isOutdated = (error: DatabaseError | null) =>
  !!error?.code && outdated.includes(error.code);
export function errorText(error: DatabaseError) {
  if (isOutdated(error))
    return `Your database needs an update first. Run ${migrationFile} in the Supabase SQL editor.`;
  if (error.code === "23503")
    return "This is still in use. Move or remove what depends on it first.";
  if (error.code === "23505") return "That name or link is already used.";
  if (error.code === "42501")
    return "This account is not allowed to do that. Sign in again as an administrator.";
  return error.message;
}
