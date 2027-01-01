import type { Account } from "./account.ts";

export type Role = "admin" | "business" | "member";
export const roleOf = ({ admin, business }: Pick<Account, "admin" | "business">): Role =>
  admin ? "admin" : business ? "business" : "member";

export const homeOf: Record<Role, string> = { admin: "/admin", business: "/business", member: "/" };
// Only for visitors and members. src/proxy.ts lists them again, because Next.js reads its list at build time.
export const visitorPages = ["/", "/explore", "/plan", "/spin", "/deals", "/about", "/saved"];

const under = (path: string, page: string) => path === page || path.startsWith(`${page}/`);
// Pages not named here are for everyone: places, tickets, the account and the legal pages.
export function canOpen(role: Role, address: string) {
  const path = address.split(/[?#]/)[0];
  if (under(path, "/admin")) return role === "admin";
  // Members apply there. Only an approved business gets the dashboard.
  if (under(path, "/business")) return role !== "admin";
  return role === "member" || !visitorPages.includes(path);
}
// Where someone goes once signed in. Empty: they stay on their account.
export function landing(role: Role, wanted: string) {
  if (wanted && canOpen(role, wanted)) return wanted;
  return role === "member" ? "" : homeOf[role];
}
