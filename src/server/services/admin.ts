import "server-only";
import { and, asc, count, desc, eq, isNotNull, isNull, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { days, reservations, routes, visitFields, type Mode, type Visit } from "@/lib/visit";
import { getDb } from "../db/client";
import {
  categories,
  cities,
  deals,
  neighborhoods,
  owners,
  places,
  reviewReports,
  reviews,
  sessions,
  users,
} from "../db/schema";
import { AppError, notFound } from "../errors";

// Everything here is for administrators. The routes check that before calling.

const line = (max: number) => z.string().trim().max(max);
const name = line(80).min(1);
const website = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]);
const photo = z
  .string()
  .max(1000)
  .refine((src) => !src || /^(https:\/\/|\/images\/|\/uploads\/)/i.test(src), "Use an HTTPS link.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time such as 09:30.");
const visit: z.ZodType<Visit> = z.strictObject({
  googleMapsUrl: line(1000).optional(),
  wazeUrl: line(1000).optional(),
  schedule: z
    .partialRecord(
      z.enum(days),
      z.strictObject({
        open: time,
        close: time,
        pause: z.strictObject({ start: time, end: time }).optional(),
      }),
    )
    .optional(),
  parking: z
    .strictObject({
      kind: z.enum(["Unknown", "Unavailable", "Free", "Paid"]),
      rate: line(20).optional(),
    })
    .optional(),
  routes: z
    .partialRecord(z.enum(Object.keys(routes) as [Mode]), z.tuple([line(200), line(200)]))
    .optional(),
  franchise: line(120).optional(),
  photos: z.array(photo).max(20).optional(),
  prices: z
    .record(line(120), z.strictObject({ from: line(20), unit: line(60).optional() }))
    .optional(),
  reservation: z.enum(reservations).optional(),
  bookingUrl: line(1000).optional(),
});

// No defaults here: a partial change must not reset what it leaves out.
const placeInput = z.strictObject({
  slug: z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use small letters, numbers and hyphens."),
  name: line(160).min(1),
  category: name,
  neighborhood: name,
  city: name.optional(),
  description: line(5000).optional(),
  price: z.number().min(0).max(1_000_000).nullable().optional(),
  image: photo.optional(),
  address: line(500).optional(),
  hours: line(2000).optional(),
  transport: line(2000).optional(),
  parking: line(500).optional(),
  tips: line(2000).optional(),
  audience: z.array(z.enum(["Solo", "Couple", "Friends", "Family"])).max(4).optional(),
  outdoor: z.boolean().optional(),
  kid_friendly: z.boolean().optional(),
  verified_at: z.coerce.date().nullable().optional(),
  website: website.optional(),
  phone: line(40).optional(),
  activities: line(2000).optional(),
  published: z.boolean().optional(),
  owner_id: z.uuid().nullable().optional(),
  visit: visit.nullable().optional(),
});
const dealInput = z.strictObject({
  place_id: z.uuid(),
  title: line(160).min(1),
  description: line(2000).optional(),
  conditions: line(2000).optional(),
  starts_on: z.iso.date().nullable().optional(),
  expires_at: z.iso.date(),
  min_members: z.number().int().min(1).max(1000).nullable().optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).nullable().optional(),
});
const ownerInput = z.strictObject({
  name: line(120).min(1),
  email: z.union([z.literal(""), z.email().max(254)]).optional(),
  phone: line(40).optional(),
  notes: line(2000).optional(),
  suspended: z.boolean().optional(),
});

// The dashboard shows hours, parking and transport as text made from the visit.
function withVisitText<T extends { visit?: Visit | null }>(input: T): T {
  if (!input.visit) return input;
  try {
    return { ...input, ...visitFields(input.visit) };
  } catch (error) {
    throw new AppError(400, "invalid", (error as Error).message);
  }
}
const id = (params: URLSearchParams) => z.uuid().parse(params.get("id"));
const key = (params: URLSearchParams, part: string) => z.string().min(1).parse(params.get(part));

type Table =
  | typeof places
  | typeof deals
  | typeof owners
  | typeof categories
  | typeof cities
  | typeof neighborhoods;
export type Resource = {
  list: () => Promise<unknown[]>;
  create?: (body: unknown) => Promise<unknown>;
  update?: (params: URLSearchParams, body: unknown) => Promise<unknown>;
  remove?: (params: URLSearchParams) => Promise<void>;
};
function resource<T extends z.ZodObject>(
  label: string,
  table: Table,
  input: T,
  order: SQL[],
  // Which row a request is about.
  row: (params: URLSearchParams) => SQL | undefined,
  prepare: (values: z.output<T>) => z.output<T> = (values) => values,
): Resource & Required<Pick<Resource, "create" | "update" | "remove">> {
  const partial = input
    .partial()
    .refine((values) => Object.keys(values).length > 0, "Send something to change.");
  return {
    list: () =>
      getDb()
        .select()
        .from(table as typeof places)
        .orderBy(...order),
    // The schema has already checked the values against this table's columns.
    create: async (body) => {
      const [created] = await getDb()
        .insert(table)
        .values(prepare(input.parse(body)) as never)
        .returning();
      return created;
    },
    update: async (params, body) => {
      const values = prepare(partial.parse(body) as z.output<T>);
      const [changed] = await getDb()
        .update(table)
        .set(values as never)
        .where(row(params) ?? sql`false`)
        .returning();
      if (!changed) throw notFound(label);
      return changed;
    },
    remove: async (params) => {
      const removed = await getDb()
        .delete(table)
        .where(row(params) ?? sql`false`)
        .returning();
      if (!removed.length) throw notFound(label);
    },
  };
}
const named = (column: SQL | typeof places.name | typeof categories.name) =>
  sql`${column} collate "und-x-icu"`;

export const resources: Record<string, Resource> = {
  places: resource("Place", places, placeInput, [named(places.name), asc(places.id)], (p) => eq(places.id, id(p)), withVisitText),
  deals: resource("Deal", deals, dealInput, [desc(deals.expires_at), asc(deals.id)], (p) => eq(deals.id, id(p))),
  owners: resource("Owner", owners, ownerInput, [named(sql`${owners.name}`), asc(owners.id)], (p) => eq(owners.id, id(p))),
  categories: resource("Category", categories, z.strictObject({ name }), [named(categories.name)], (p) => eq(categories.name, key(p, "name"))),
  cities: resource("City", cities, z.strictObject({ name }), [named(sql`${cities.name}`)], (p) => eq(cities.name, key(p, "name"))),
  neighborhoods: resource(
    "Neighborhood",
    neighborhoods,
    z.strictObject({ city: name, name }),
    [named(sql`${neighborhoods.name}`), asc(neighborhoods.city)],
    (p) => and(eq(neighborhoods.city, key(p, "city")), eq(neighborhoods.name, key(p, "name"))),
  ),
  // Members write these. Administrators read them here and moderate them below.
  reviews: {
    list: () => getDb().select().from(reviews).orderBy(desc(reviews.created_at), reviews.id),
  },
  reports: {
    list: () =>
      getDb().select().from(reviewReports).orderBy(desc(reviewReports.created_at), reviewReports.id),
  },
};

export const moderationInput = z.strictObject({
  status: z.enum(["pending", "published", "hidden"]),
});
export async function moderateReview(
  reviewId: string,
  { status }: z.infer<typeof moderationInput>,
) {
  return getDb().transaction(async (tx) => {
    const [before] = await tx
      .select({ status: reviews.status })
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .for("update");
    if (!before) throw notFound("Review");
    // Approving or hiding a review settles its reports.
    if (before.status !== status)
      await tx.delete(reviewReports).where(eq(reviewReports.review_id, reviewId));
    const [review] = await tx
      .update(reviews)
      .set({ status })
      .where(eq(reviews.id, reviewId))
      .returning();
    return review;
  });
}

export async function dismissReports(reviewId: string) {
  await getDb().delete(reviewReports).where(eq(reviewReports.review_id, reviewId));
}

export const membersPerPage = 25;
export const membersQuery = z.object({
  search: z.string().trim().max(254).default(""),
  state: z.enum(["all", "active", "suspended"]).default("all"),
  page: z.coerce.number().int().min(0).max(100_000).default(0),
});
export async function listMembers({ search, state, page }: z.infer<typeof membersQuery>) {
  const db = getDb();
  const where = and(
    search ? sql`position(lower(${search}) in lower(${users.email})) > 0` : undefined,
    state === "all"
      ? undefined
      : state === "suspended"
        ? isNotNull(users.suspendedAt)
        : isNull(users.suspendedAt),
  );
  const [[{ total }], items] = await Promise.all([
    db.select({ total: count() }).from(users).where(where),
    db
      .select({
        id: users.id,
        email: users.email,
        joined_at: users.createdAt,
        last_seen_at: users.lastSignInAt,
        suspended: sql<boolean>`${users.suspendedAt} is not null`,
        protected: sql<boolean>`${users.role} = 'admin'`,
        review_count: db.$count(reviews, eq(reviews.user_id, users.id)),
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt), users.id)
      .limit(membersPerPage)
      .offset(page * membersPerPage),
  ]);
  return { items, total };
}
// Administrators cannot lock out or delete each other, or themselves.
const ordinaryMember = (memberId: string) => and(eq(users.id, memberId), ne(users.role, "admin"));
async function explainMiss(memberId: string): Promise<never> {
  const [admin] = await getDb().select({ id: users.id }).from(users).where(eq(users.id, memberId));
  if (!admin) throw notFound("Account");
  throw new AppError(403, "not_allowed", "Administrator accounts cannot be changed here.");
}
export const suspensionInput = z.strictObject({ suspended: z.boolean() });
export async function setSuspended(memberId: string, { suspended }: z.infer<typeof suspensionInput>) {
  const changed = await getDb().transaction(async (tx) => {
    const rows = await tx
      .update(users)
      .set({ suspendedAt: suspended ? new Date() : null, updatedAt: new Date() })
      .where(ordinaryMember(memberId))
      .returning({ id: users.id });
    if (rows.length && suspended) await tx.delete(sessions).where(eq(sessions.userId, memberId));
    return rows.length > 0;
  });
  if (!changed) await explainMiss(memberId);
}
export async function removeMember(memberId: string) {
  // Their sessions, saved places, reviews and reports go too, through their foreign keys.
  const removed = await getDb()
    .delete(users)
    .where(ordinaryMember(memberId))
    .returning({ id: users.id });
  if (!removed.length) await explainMiss(memberId);
}
