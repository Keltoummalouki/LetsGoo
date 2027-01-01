import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { accountHref } from "@/lib/return-path";
import { homeOf, roleOf, type Role } from "@/lib/roles";
import { currentUser } from "./auth";
import { getDb } from "./db/client";
import { owners } from "./db/schema";

// Null when nobody is signed in.
export async function currentRole(
  request: Pick<Request, "headers">,
  check?: Parameters<typeof currentUser>[1],
): Promise<Role | null> {
  const user = await currentUser(request, check);
  if (!user) return null;
  const business = !user.admin && (await getDb().$count(owners, eq(owners.user_id, user.id))) > 0;
  return roleOf({ admin: user.admin, business });
}
// Call it first in every page of the admin dashboard. A layout would not run again on each visit.
export async function requireAdminPage(address: string) {
  const role = await currentRole({ headers: await headers() });
  if (!role) redirect(accountHref(address));
  if (role !== "admin") redirect(homeOf[role]);
}
