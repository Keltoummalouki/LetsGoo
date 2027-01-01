import { eq } from "drizzle-orm";
import { unstable_doesMiddlewareMatch as matches } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import { visitorPages } from "@/lib/roles";
import { config, proxy } from "@/proxy";
import * as auth from "@/server/auth";
import { getDb } from "@/server/db/client";
import { owners, users } from "@/server/db/schema";
import { requireAdminPage } from "@/server/page-access";
import { member, newVenue, site } from "./helpers";

const asked = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => asked.headers }));
// The other tests replace all of it. These need the real requests and redirects.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (work: () => unknown) => void work(),
}));

type Person = { cookie: string };
// Where the visitors' pages and /business send someone. Null: the page opens.
async function sentTo(path: string, as?: Person) {
  const reply = await proxy(new NextRequest(site + path, { headers: as && { cookie: as.cookie } }));
  return reply.headers.get("location")?.replace(site, "") ?? null;
}
// The same for the admin dashboard.
async function adminSendsTo(as?: Person, path = "/admin") {
  asked.headers = new Headers(as && { cookie: as.cookie });
  try {
    await requireAdminPage(path);
    return null;
  } catch (error) {
    const [kind, , to] = String((error as { digest?: string }).digest).split(";");
    if (kind !== "NEXT_REDIRECT") throw error;
    return to;
  }
}

test("the admin dashboard opens for administrators only", async () => {
  const [admin, reader, { person }] = await Promise.all([member({ admin: true }), member(), newVenue()]);
  expect(await adminSendsTo(admin)).toBeNull();
  expect(await adminSendsTo(reader)).toBe("/");
  expect(await adminSendsTo(person)).toBe("/business");
  expect(await adminSendsTo(undefined, "/admin?section=users")).toBe("/account?next=%2Fadmin%3Fsection%3Dusers");
  expect(await adminSendsTo({ cookie: "better-auth.session_token=made.up" })).toBe("/account?next=%2Fadmin");
});

test("losing the role or being suspended closes the dashboard at once", async () => {
  const admin = await member({ admin: true });
  const change = (values: Partial<typeof users.$inferInsert>) =>
    getDb().update(users).set(values).where(eq(users.id, admin.id));
  await change({ suspendedAt: new Date() });
  expect(await adminSendsTo(admin)).toBe("/account?next=%2Fadmin");
  await change({ suspendedAt: null, role: "member" });
  expect(await adminSendsTo(admin)).toBe("/");
  // Their access token still says administrator. It must not send them back to the dashboard.
  expect(await sentTo("/", admin)).toBeNull();
});

test("administrators and businesses are sent from the visitors' pages to their own", async () => {
  const [admin, reader, { person }] = await Promise.all([member({ admin: true }), member(), newVenue()]);
  for (const path of visitorPages) {
    expect(await sentTo(path), path).toBeNull();
    expect(await sentTo(path, reader), path).toBeNull();
    expect(await sentTo(path, admin), path).toBe("/admin");
    expect(await sentTo(`${path}?q=a`, person), path).toBe("/business");
  }
  expect(await sentTo("/business", admin)).toBe("/admin");
  expect(await sentTo("/business", person)).toBeNull();
  // Members apply there.
  expect(await sentTo("/business", reader)).toBeNull();
});

test("an administrator who also runs a place keeps the admin dashboard", async () => {
  const admin = await member({ admin: true });
  await getDb().insert(owners).values({ user_id: admin.id, name: "Side business" });
  expect(await adminSendsTo(admin)).toBeNull();
  expect(await sentTo("/business", admin)).toBe("/admin");
});

test("a database problem does not close pages that anyone may read", async () => {
  const asking = vi.spyOn(auth, "currentUser").mockRejectedValue(new Error("No database"));
  expect(await sentTo("/explore")).toBeNull();
  expect(asking).toHaveBeenCalled();
  // The dashboard stays closed instead.
  await expect(adminSendsTo()).rejects.toThrow("No database");
  asking.mockRestore();
});

test("the role check runs on the right pages, and only with a session cookie", () => {
  const runs = (path: string, cookies: Record<string, string> = {}) =>
    matches({ config, url: path, cookies, nextConfig: {} });
  for (const name of ["better-auth.session_token", "__Secure-better-auth.session_token"]) {
    for (const path of [...visitorPages, "/business"]) expect(runs(path, { [name]: "x" }), path).toBe(true);
    for (const path of ["/places/a", "/tickets/ABC", "/account", "/terms", "/api/me"])
      expect(runs(path, { [name]: "x" }), path).toBe(false);
  }
  for (const path of visitorPages) expect(runs(path), path).toBe(false);
});
