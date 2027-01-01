import "server-only";
import { z } from "zod";
import { readPhone } from "@/lib/phone";
import {
  days,
  entryKinds,
  facilities,
  networks,
  reservations,
  routes,
  socialLink,
  visitFields,
  type Mode,
  type Network,
  type Visit,
} from "@/lib/visit";
import { AppError } from "../errors";

// What a place may hold. Administrators set everything, owners only their part.

export const line = (max: number) => z.string().trim().max(max);
export const name = line(80).min(1);
// Saved in international form, such as +212612345678. Empty means it is not a real number.
export const phone = line(40)
  .overwrite((text) => readPhone(text)?.number ?? "")
  .min(1, "Enter a valid phone number, with its country code.");
export const optionalPhone = z.union([z.literal(""), phone]);
const website = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]);
const photo = z
  .string()
  .max(1000)
  .refine((src) => !src || /^(https:\/\/|\/images\/|\/uploads\/)/i.test(src), "Use an HTTPS link.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time such as 09:30.");
export const schedule = z.partialRecord(
  z.enum(days),
  z.strictObject({
    open: time,
    close: time,
    pause: z.strictObject({ start: time, end: time }).optional(),
  }),
);
const social = (network: Network) =>
  line(300)
    .transform((text, context) => {
      const link = text && socialLink(network, text);
      if (text && !link)
        context.addIssue(`Enter your ${networks[network].label} name, or a link to your page.`);
      return link;
    })
    .optional();
const visit = z.strictObject({
  googleMapsUrl: line(1000).optional(),
  wazeUrl: line(1000).optional(),
  schedule: schedule.optional(),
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
  email: z.union([z.literal(""), z.email().max(254)]).optional(),
  social: z
    .strictObject({
      instagram: social("instagram"),
      tiktok: social("tiktok"),
      facebook: social("facebook"),
    })
    .optional(),
  entry: z.array(z.enum(entryKinds)).max(entryKinds.length).optional(),
  facilities: z.array(z.enum(facilities)).max(facilities.length).optional(),
});

// No defaults here: a partial change must not reset what it leaves out.
export const placeInput = z.strictObject({
  slug: z
    .string()
    .max(120)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use small letters, numbers and hyphens."),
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
  audience: z
    .array(z.enum(["Solo", "Couple", "Friends", "Family"]))
    .max(4)
    .optional(),
  outdoor: z.boolean().optional(),
  kid_friendly: z.boolean().optional(),
  verified_at: z.coerce.date().nullable().optional(),
  website: website.optional(),
  phone: optionalPhone.optional(),
  activities: line(2000).optional(),
  published: z.boolean().optional(),
  owner_id: z.uuid().nullable().optional(),
  visit: visit.nullable().optional(),
});
// The name, category, neighborhood, page link and visibility stay with administrators.
// So does the brand, which decides whose pages list this place as a branch.
export const ownerPlaceInput = placeInput
  .pick({
    description: true,
    price: true,
    image: true,
    address: true,
    hours: true,
    transport: true,
    parking: true,
    tips: true,
    audience: true,
    outdoor: true,
    kid_friendly: true,
    website: true,
    phone: true,
    activities: true,
  })
  .extend({ visit: visit.omit({ franchise: true }).optional() })
  .partial()
  .refine((values) => Object.keys(values).length > 0, "Send something to change.");

// The profile a business completes before we confirm it. Its page goes online from this alone.
export const proposalInput = z.strictObject({
  name: line(160).min(1),
  category: name,
  city: name,
  neighborhood: name,
  address: line(500).min(1),
  phone: optionalPhone.optional(),
  price: z.number().min(0).max(1_000_000),
  outdoor: z.boolean(),
  kid_friendly: z.boolean(),
  image: photo.min(1, "Add at least one photo."),
  visit: visit
    .omit({ franchise: true })
    .required({ schedule: true, parking: true })
    .refine(({ schedule }) => Object.keys(schedule).length > 0, {
      path: ["schedule"],
      message: "Choose at least one day when you’re open.",
    }),
});

// The dashboard shows hours, parking and transport as text made from the visit.
export function withVisitText<T extends { visit?: Visit | null }>(input: T): T {
  if (!input.visit) return input;
  try {
    return { ...input, ...visitFields(input.visit) };
  } catch (error) {
    throw new AppError(400, "invalid", (error as Error).message);
  }
}
