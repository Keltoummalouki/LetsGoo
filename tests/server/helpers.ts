import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, vi } from "vitest";
import * as authRoute from "@/app/api/auth/[...all]/route";
import { getDb } from "@/server/db/client";
import { categories, cities, neighborhoods, owners, places, reviews, users } from "@/server/db/schema";

export const site = "http://localhost:3000";
export const password = "a-long-test-password";

type Handler<P> = (request: Request, context: { params: Promise<P> }) => Promise<Response>;
type Options<P> = {
  method?: string;
  params?: P;
  body?: unknown;
  as?: { cookie: string };
  headers?: Record<string, string | null>;
};
// Calls a route as the browser would.
export async function call<P>(
  handler: Handler<P>,
  path: string,
  { method = "GET", params, body, as, headers = {} }: Options<P> = {},
) {
  const all = new Headers({ host: "localhost:3000", origin: site });
  if (as) all.set("cookie", as.cookie);
  if (body !== undefined) all.set("content-type", "application/json");
  for (const [name, value] of Object.entries(headers))
    if (value === null) all.delete(name);
    else all.set(name, value);
  const response = await handler(
    new Request(site + path, {
      method,
      headers: all,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve((params ?? {}) as P) },
  );
  const text = await response.text();
  return {
    status: response.status,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: (text ? JSON.parse(text) : null) as any,
    headers: response.headers,
  };
}
export const auth = (path: string, body?: unknown, options: Options<unknown> = {}) =>
  call(
    (request: Request) => (body === undefined ? authRoute.GET(request) : authRoute.POST(request)),
    `/api/auth${path}`,
    { method: body === undefined ? "GET" : "POST", body, ...options },
  );
export const cookieOf = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

// Without an email service, links are printed. Returns the ones sent meanwhile.
export async function linksSent(during: () => Promise<unknown>) {
  const print = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    await during();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return print.mock.calls.flatMap(([text]) => String(text).match(/https?:\/\/\S+/g) ?? []);
  } finally {
    print.mockRestore();
  }
}
export type Member = { id: string; email: string; cookie: string };
export async function signIn(email: string, secret = password) {
  const reply = await auth("/sign-in/email", { email, password: secret });
  return { ...reply, cookie: cookieOf(reply.headers) };
}
export async function member({ admin = false } = {}): Promise<Member> {
  const email = `${randomUUID()}@example.com`;
  await linksSent(async () => {
    const reply = await auth("/sign-up/email", { name: "", email, password });
    expect(reply.status).toBe(200);
  });
  const [user] = await getDb()
    .update(users)
    .set({ emailVerified: true, role: admin ? "admin" : "member" })
    .where(eq(users.email, email))
    .returning({ id: users.id });
  const { cookie } = await signIn(email);
  return { id: user.id, email, cookie };
}

type NewPlace = Partial<typeof places.$inferInsert>;
export async function newPlace(fields: NewPlace = {}) {
  const db = getDb();
  const id = randomUUID();
  const values = {
    id,
    slug: `place-${id}`,
    name: `Place ${id.slice(0, 8)}`,
    category: "Culture",
    city: "Casablanca",
    neighborhood: "Anfa",
    description: "A place made by the tests.",
    published: true,
    price: 40,
    audience: ["Friends"],
    ...fields,
  };
  await db.insert(categories).values({ name: values.category }).onConflictDoNothing();
  await db.insert(cities).values({ name: values.city }).onConflictDoNothing();
  await db
    .insert(neighborhoods)
    .values({ city: values.city, name: values.neighborhood })
    .onConflictDoNothing();
  const [place] = await db.insert(places).values(values).returning();
  return place;
}
// An owner with an account, and their place.
export async function newVenue(fields: NewPlace = {}) {
  const person = await member();
  const [owner] = await getDb()
    .insert(owners)
    .values({ user_id: person.id, name: "Bowling SARL", email: person.email })
    .returning();
  return { person, owner, place: await newPlace({ owner_id: owner.id, ...fields }) };
}
export async function newReview(
  place: { id: string },
  author: { id: string },
  fields: Partial<typeof reviews.$inferInsert> = {},
) {
  const [review] = await getDb()
    .insert(reviews)
    .values({
      place_id: place.id,
      user_id: author.id,
      rating: 4,
      body: "A calm afternoon, worth the trip.",
      status: "published",
      ...fields,
    })
    .returning();
  return review;
}
