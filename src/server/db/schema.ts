import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  pgView,
  doublePrecision,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Rate, Schedule } from "@/lib/booking";
import type { Proposal } from "@/lib/business";
import type { Visit } from "@/lib/visit";

// Property names match the columns, because the pages already use those names.
const instant = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => instant("created_at").notNull().defaultNow();

// Accounts. Better Auth reads and writes these four tables and rate_limits.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().default(""),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role", { enum: ["member", "admin"] })
      .notNull()
      .default("member"),
    suspendedAt: instant("suspended_at"),
    // Which terms its owner agreed to.
    termsVersion: text("terms_version"),
    // What business owners tell us when they sign up. It only fills in their first request.
    businessName: text("business_name"),
    phone: text("phone"),
    lastSignInAt: instant("last_sign_in_at"),
    createdAt: createdAt(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [check("users_role_check", sql`${t.role} in ('member', 'admin')`)],
);
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: instant("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: instant("access_token_expires_at"),
    refreshTokenExpiresAt: instant("refresh_token_expires_at"),
    scope: text("scope"),
    // A hash, never the password itself.
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("accounts_user_id_idx").on(t.userId),
    unique("accounts_provider_key").on(t.providerId, t.accountId),
  ],
);
export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: instant("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);
export const rateLimits = pgTable("rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// Catalog.
export const categories = pgTable("categories", { name: text("name").primaryKey() });
export const cities = pgTable("cities", { name: text("name").primaryKey() });
export const neighborhoods = pgTable(
  "neighborhoods",
  {
    city: text("city")
      .notNull()
      .default("Casablanca")
      .references(() => cities.name, { onUpdate: "cascade" }),
    name: text("name").notNull(),
  },
  // Two cities can each have a "City center".
  (t) => [primaryKey({ columns: [t.city, t.name] })],
);
// Who runs places. Never public: administrators see it all, and owners see theirs without the notes.
export const owners = pgTable("owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  // The account that manages these places. null is only a contact record.
  // A trigger in drizzle/0003_owner_accounts.sql clears the record when that account goes.
  user_id: uuid("user_id")
    .unique()
    .references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  notes: text("notes").notNull().default(""),
  suspended: boolean("suspended").notNull().default(false),
  // The last day of premium, in Casablanca. Only setPremium changes it, so the history is complete.
  premium_until: date("premium_until"),
  // The last day that we already sent a reminder about.
  premium_reminded_for: date("premium_reminded_for"),
  created_at: createdAt(),
});
// Who switched premium on or off, and what the business paid. Only administrators see it.
export const premiumChanges = pgTable(
  "premium_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    owner_id: uuid("owner_id")
      .notNull()
      .references(() => owners.id, { onDelete: "cascade" }),
    changed_by: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
    // null switched it off.
    until: date("until"),
    // In MAD. 0 means it was given for free.
    paid: numeric("paid", { mode: "number" }),
    created_at: createdAt(),
  },
  (t) => [
    check("premium_changes_paid_check", sql`${t.paid} >= 0`),
    check("premium_changes_until_paid_check", sql`(${t.until} is null) = (${t.paid} is null)`),
    index("premium_changes_owner_id_created_at_idx").on(t.owner_id, t.created_at),
    index("premium_changes_changed_by_idx").on(t.changed_by),
  ],
);
export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    category: text("category")
      .notNull()
      .references(() => categories.name, { onUpdate: "cascade" }),
    city: text("city").notNull().default("Casablanca"),
    neighborhood: text("neighborhood").notNull(),
    description: text("description").notNull().default(""),
    // null means nobody has confirmed the price; 0 means free.
    price: numeric("price", { mode: "number" }),
    image: text("image").notNull().default(""),
    address: text("address").notNull().default(""),
    hours: text("hours").notNull().default(""),
    transport: text("transport").notNull().default(""),
    parking: text("parking").notNull().default(""),
    tips: text("tips").notNull().default(""),
    audience: text("audience").array().notNull().default([]),
    outdoor: boolean("outdoor").notNull().default(false),
    kid_friendly: boolean("kid_friendly").notNull().default(false),
    verified_at: instant("verified_at"),
    website: text("website").notNull().default(""),
    phone: text("phone").notNull().default(""),
    activities: text("activities").notNull().default(""),
    published: boolean("published").notNull().default(false),
    // Restrict, so deleting a suspended owner cannot put their places back online.
    owner_id: uuid("owner_id").references(() => owners.id, { onDelete: "restrict" }),
    visit: jsonb("visit").$type<Visit>(),
    // When the owner last changed the page themselves.
    owner_updated_at: instant("owner_updated_at"),
    created_at: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "places_neighborhood_fkey",
      columns: [t.city, t.neighborhood],
      foreignColumns: [neighborhoods.city, neighborhoods.name],
    }).onUpdate("cascade"),
    check("places_price_check", sql`${t.price} >= 0`),
    check("places_visit_check", sql`${t.visit} is null or jsonb_typeof(${t.visit}) = 'object'`),
    index("places_published_category_idx").on(t.published, t.category),
    index("places_city_neighborhood_idx").on(t.city, t.neighborhood),
    index("places_owner_id_idx").on(t.owner_id),
  ],
);
// How many people looked at a place on one day, in Casablanca.
export const placeViews = pgTable(
  "place_views",
  {
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    visitors: integer("visitors").notNull(),
  },
  (t) => [primaryKey({ columns: [t.place_id, t.day] })],
);
// Who was counted today, as a code that says nothing by itself. Deleted the next day.
export const placeVisitors = pgTable(
  "place_visitors",
  {
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    code: text("code").notNull(),
  },
  (t) => [primaryKey({ columns: [t.place_id, t.day, t.code] })],
);
export const deals = pgTable(
  "deals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    conditions: text("conditions").notNull().default(""),
    starts_on: date("starts_on"),
    expires_at: date("expires_at").notNull(),
    min_members: integer("min_members"),
    // 1 is Monday. null means every day.
    weekdays: integer("weekdays").array(),
  },
  (t) => [
    check("deals_dates_check", sql`${t.starts_on} <= ${t.expires_at}`),
    check("deals_min_members_check", sql`${t.min_members} > 0`),
    check(
      "deals_weekdays_check",
      sql`cardinality(${t.weekdays}) > 0 and ${t.weekdays} <@ array[1,2,3,4,5,6,7]`,
    ),
    index("deals_place_expiry_idx").on(t.place_id, t.expires_at),
  ],
);

// Someone asks to manage a place, listed already or new. Administrators answer.
export const placeRequests = pgTable(
  "place_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // For a new place, set once it is approved.
    place_id: uuid("place_id").references(() => places.id, { onDelete: "cascade" }),
    proposal: jsonb("proposal").$type<Proposal>(),
    business_name: text("business_name").notNull(),
    phone: text("phone").notNull(),
    // How we can check that they run a listed place. Empty for a new one.
    proof: text("proof").notNull(),
    status: text("status", { enum: ["pending", "approved", "refused"] })
      .notNull()
      .default("pending"),
    // What the administrator tells them.
    answer: text("answer").notNull().default(""),
    created_at: createdAt(),
    decided_at: instant("decided_at"),
  },
  (t) => [
    check("place_requests_status_check", sql`${t.status} in ('pending', 'approved', 'refused')`),
    check(
      "place_requests_subject_check",
      sql`${t.place_id} is not null or ${t.proposal} is not null`,
    ),
    uniqueIndex("place_requests_pending_key")
      .on(t.user_id, t.place_id)
      .where(sql`${t.status} = 'pending'`),
    index("place_requests_place_id_idx").on(t.place_id),
    index("place_requests_status_idx").on(t.status, t.created_at.desc()),
  ],
);

// What members add.
export const favorites = pgTable(
  "favorites",
  {
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.place_id] }),
    index("favorites_place_id_idx").on(t.place_id),
  ],
);
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    display_name: text("display_name"),
    status: text("status", { enum: ["pending", "published", "hidden"] })
      .notNull()
      .default("pending"),
    created_at: createdAt(),
  },
  (t) => [
    unique("reviews_user_place_key").on(t.user_id, t.place_id),
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
    check("reviews_body_check", sql`char_length(${t.body}) between 10 and 2000`),
    check("reviews_display_name_check", sql`char_length(${t.display_name}) <= 80`),
    check("reviews_status_check", sql`${t.status} in ('pending', 'published', 'hidden')`),
    index("reviews_place_status_idx").on(t.place_id, t.status, t.created_at.desc()),
  ],
);
export const reviewReports = pgTable(
  "review_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    review_id: uuid("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason", { enum: ["spam", "offensive", "untrue", "private"] }).notNull(),
    created_at: createdAt(),
  },
  (t) => [
    unique("review_reports_review_user_key").on(t.review_id, t.user_id),
    check(
      "review_reports_reason_check",
      sql`${t.reason} in ('spam', 'offensive', 'untrue', 'private')`,
    ),
  ],
);
// Counts what each person sent in the last day. Deleting a review does not reset it.
export const memberActivity = pgTable(
  "member_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["review", "report", "request", "photo", "booking", "pass"],
    }).notNull(),
    created_at: createdAt(),
  },
  (t) => [index("member_activity_idx").on(t.user_id, t.kind, t.created_at)],
);

// What a place lets people book. Named so because the pages already call deals "offers".
export const bookingOffers = pgTable(
  "booking_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    // "person" uses one unit of the capacity each. "group" uses one for every max_people:
    // a lane, a table or a room.
    price_per: text("price_per", { enum: ["person", "group"] }).notNull(),
    capacity: integer("capacity").notNull(),
    max_people: integer("max_people").notNull(),
    // Every duration it is sold for. They all share the capacity.
    rates: jsonb("rates").$type<Rate[]>().notNull(),
    // null follows the opening hours of the place.
    schedule: jsonb("schedule").$type<Schedule>(),
    step_minutes: integer("step_minutes").notNull().default(60),
    notice_minutes: integer("notice_minutes").notNull().default(60),
    active: boolean("active").notNull().default(true),
    created_at: createdAt(),
  },
  (t) => [
    check("booking_offers_price_per_check", sql`${t.price_per} in ('person', 'group')`),
    check("booking_offers_capacity_check", sql`${t.capacity} > 0`),
    check("booking_offers_max_people_check", sql`${t.max_people} > 0`),
    check("booking_offers_step_check", sql`${t.step_minutes} > 0`),
    check("booking_offers_notice_check", sql`${t.notice_minutes} >= 0`),
    check(
      "booking_offers_rates_check",
      sql`jsonb_typeof(${t.rates}) = 'array' and jsonb_array_length(${t.rates}) > 0`,
    ),
    index("booking_offers_place_id_idx").on(t.place_id),
  ],
);
export const placeClosures = pgTable(
  "place_closures",
  {
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
  },
  (t) => [primaryKey({ columns: [t.place_id, t.day] })],
);
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // What the guest shows at the entrance.
    code: text("code").notNull().unique(),
    // Restrict, so nothing that people booked can disappear, nor its place.
    offer_id: uuid("offer_id")
      .notNull()
      .references(() => bookingOffers.id, { onDelete: "restrict" }),
    // null when the business added it, or once the guest deleted their account.
    // A trigger in drizzle/0005_forget_guest.sql then clears their details.
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    starts_at: instant("starts_at").notNull(),
    ends_at: instant("ends_at").notNull(),
    people: integer("people").notNull(),
    units: integer("units").notNull(),
    // Kept as agreed, whatever happens to the offer later.
    offer_name: text("offer_name").notNull(),
    price: numeric("price", { mode: "number" }).notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    note: text("note").notNull().default(""),
    status: text("status", { enum: ["confirmed", "cancelled"] })
      .notNull()
      .default("confirmed"),
    cancelled_by: text("cancelled_by", { enum: ["guest", "business"] }),
    cancel_reason: text("cancel_reason").notNull().default(""),
    // Their ticket was scanned. It works once.
    checked_in_at: instant("checked_in_at"),
    created_at: createdAt(),
  },
  (t) => [
    check("bookings_status_check", sql`${t.status} in ('confirmed', 'cancelled')`),
    check("bookings_cancelled_by_check", sql`${t.cancelled_by} in ('guest', 'business')`),
    check("bookings_times_check", sql`${t.ends_at} > ${t.starts_at}`),
    check("bookings_people_check", sql`${t.people} > 0 and ${t.units} > 0`),
    check("bookings_price_check", sql`${t.price} >= 0`),
    // A double click books once.
    uniqueIndex("bookings_guest_time_key")
      .on(t.user_id, t.offer_id, t.starts_at)
      .where(sql`${t.status} = 'confirmed'`),
    index("bookings_offer_id_starts_at_idx").on(t.offer_id, t.starts_at),
    index("bookings_user_id_starts_at_idx").on(t.user_id, t.starts_at),
  ],
);

// Cards and bracelets that a place sells, such as a day pass or ten entries.
export const passPlans = pgTable(
  "pass_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    place_id: uuid("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    price: numeric("price", { mode: "number" }).notNull(),
    // null is unlimited.
    entries: integer("entries"),
    // How long it lasts, from the day it is paid.
    days: integer("days").notNull(),
    active: boolean("active").notNull().default(true),
    created_at: createdAt(),
  },
  (t) => [
    check("pass_plans_price_check", sql`${t.price} >= 0`),
    check("pass_plans_entries_check", sql`${t.entries} > 0`),
    check("pass_plans_days_check", sql`${t.days} > 0`),
    index("pass_plans_place_id_idx").on(t.place_id),
  ],
);
export const passes = pgTable(
  "passes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    plan_id: uuid("plan_id")
      .notNull()
      .references(() => passPlans.id, { onDelete: "restrict" }),
    // null when the business sold it at the desk, or once the guest deleted their account.
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    // Kept as sold, whatever happens to the plan later.
    plan_name: text("plan_name").notNull(),
    price: numeric("price", { mode: "number" }).notNull(),
    entries: integer("entries"),
    days: integer("days").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    // It waits until the business has been paid.
    status: text("status", { enum: ["waiting", "active", "cancelled"] })
      .notNull()
      .default("waiting"),
    // The last day it works, in Casablanca.
    valid_until: date("valid_until"),
    cancelled_by: text("cancelled_by", { enum: ["guest", "business"] }),
    cancel_reason: text("cancel_reason").notNull().default(""),
    created_at: createdAt(),
  },
  (t) => [
    check("passes_status_check", sql`${t.status} in ('waiting', 'active', 'cancelled')`),
    check("passes_cancelled_by_check", sql`${t.cancelled_by} in ('guest', 'business')`),
    check("passes_active_check", sql`${t.status} <> 'active' or ${t.valid_until} is not null`),
    // A double click asks once.
    uniqueIndex("passes_waiting_key")
      .on(t.user_id, t.plan_id)
      .where(sql`${t.status} = 'waiting'`),
    index("passes_plan_id_idx").on(t.plan_id, t.created_at.desc()),
    index("passes_user_id_idx").on(t.user_id, t.created_at.desc()),
  ],
);
// Every time someone came in with a pass.
export const passEntries = pgTable(
  "pass_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pass_id: uuid("pass_id")
      .notNull()
      .references(() => passes.id, { onDelete: "cascade" }),
    people: integer("people").notNull(),
    created_at: createdAt(),
  },
  (t) => [
    check("pass_entries_people_check", sql`${t.people} > 0`),
    index("pass_entries_pass_id_idx").on(t.pass_id, t.created_at.desc()),
  ],
);

// The only thing visitors read places from: it leaves out drafts and suspended owners.
// Its SQL is in drizzle/0011_premium_cards.sql.
export const placeCards = pgView("place_cards", {
  id: uuid("id").notNull(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  neighborhood: text("neighborhood").notNull(),
  city: text("city").notNull(),
  address: text("address").notNull(),
  price: numeric("price", { mode: "number" }),
  image: text("image").notNull(),
  activities: text("activities").notNull(),
  audience: text("audience").array().notNull(),
  outdoor: boolean("outdoor").notNull(),
  kid_friendly: boolean("kid_friendly").notNull(),
  transport: text("transport").notNull(),
  parking: text("parking").notNull(),
  franchise: text("franchise"),
  search_text: text("search_text").notNull(),
  review_count: integer("review_count").notNull(),
  rating: doublePrecision("rating"),
  premium: boolean("premium").notNull(),
}).existing();
