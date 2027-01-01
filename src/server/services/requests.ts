import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { slugify } from "@/lib/admin";
import { isComplete, type Proposal } from "@/lib/business";
import { getDb, type Queries } from "../db/client";
import { owners, placeRequests, places, reviews, users } from "../db/schema";
import { postEmail } from "../email";
import { env } from "../env";
import { AppError, notFound } from "../errors";
import { canBeFiled } from "./business";
import { line } from "./place-input";

// How administrators answer people who ask to manage a place.

export async function listRequests() {
  return getDb()
    .select({ request: placeRequests, email: users.email })
    .from(placeRequests)
    .innerJoin(users, eq(users.id, placeRequests.user_id))
    .orderBy(desc(placeRequests.created_at), placeRequests.id)
    .then((rows) => rows.map(({ request, email }) => ({ ...request, email })));
}

export const decisionInput = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("approved") }),
  z.strictObject({
    status: z.literal("refused"),
    answer: line(1000).min(1, "Tell them why."),
  }),
]);
type Request = typeof placeRequests.$inferSelect;

// One account is one owner, however many places it runs.
async function ownerFor(db: Queries, request: Request, email: string) {
  await db
    .insert(owners)
    .values({ user_id: request.user_id, name: request.business_name, email, phone: request.phone })
    .onConflictDoNothing({ target: owners.user_id });
  const [owner] = await db
    .select({ id: owners.id, suspended: owners.suspended })
    .from(owners)
    .where(eq(owners.user_id, request.user_id));
  if (owner.suspended)
    throw new AppError(409, "suspended", "This owner is suspended. Reactivate them first.");
  return owner.id;
}
async function giveExisting(db: Queries, placeId: string, ownerId: string) {
  // Two administrators answering at once take turns here.
  const [place] = await db.select().from(places).where(eq(places.id, placeId)).for("update");
  if (place.owner_id && place.owner_id !== ownerId) {
    const [current] = await db.select().from(owners).where(eq(owners.id, place.owner_id));
    // Someone else's account may only lose a place on purpose, in the place form.
    if (current.user_id || current.suspended)
      throw new AppError(
        409,
        "managed",
        `${current.name} already manages this place. Change its owner on the place first.`,
      );
  }
  const [given] = await db
    .update(places)
    .set({ owner_id: ownerId })
    .where(eq(places.id, placeId))
    .returning();
  return given;
}
async function addNew(db: Queries, proposal: Proposal, ownerId: string) {
  if (!(await canBeFiled(db, proposal)))
    throw new AppError(
      409,
      "changed",
      "Its category or neighborhood no longer exists. Add it again, then approve.",
    );
  const short = randomUUID().slice(0, 8);
  // Arabic names leave no letters for a link.
  const slug = slugify(proposal.name).slice(0, 100).replace(/-$/, "") || `place-${short}`;
  const [taken] = await db.select({ id: places.id }).from(places).where(eq(places.slug, slug));
  // A complete profile was checked just now, so visitors can find it straight away.
  const ready = isComplete(proposal);
  const [added] = await db
    .insert(places)
    .values({
      ...proposal,
      slug: taken ? `${slug}-${short}` : slug,
      owner_id: ownerId,
      published: ready,
      verified_at: ready ? new Date() : null,
    })
    .returning();
  return added;
}

export async function answerRequest(id: string, decision: z.infer<typeof decisionInput>) {
  const { email, place, ...answered } = await getDb().transaction(async (tx) => {
    const [request] = await tx
      .select()
      .from(placeRequests)
      .where(eq(placeRequests.id, id))
      .for("update");
    if (!request) throw notFound("Request");
    if (request.status !== "pending")
      throw new AppError(409, "already_answered", "This request has already been answered.");
    const [{ email }] = await tx
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, request.user_id));
    let place: typeof places.$inferSelect | undefined;
    if (decision.status === "approved") {
      const ownerId = await ownerFor(tx, request, email);
      place = request.place_id
        ? await giveExisting(tx, request.place_id, ownerId)
        : await addNew(tx, request.proposal!, ownerId);
      // Nobody reviews their own business.
      await tx
        .update(reviews)
        .set({ status: "hidden" })
        .where(and(eq(reviews.place_id, place.id), eq(reviews.user_id, request.user_id)));
    } else if (request.place_id)
      [place] = await tx.select().from(places).where(eq(places.id, request.place_id));
    const [answered] = await tx
      .update(placeRequests)
      .set({ ...decision, place_id: place?.id ?? null, decided_at: new Date() })
      .where(eq(placeRequests.id, id))
      .returning();
    return { ...answered, email, place };
  });
  const placeName = place?.name ?? answered.proposal!.name;
  const approved = answered.status === "approved";
  postEmail(email, {
    subject: approved ? `You now manage ${placeName}` : `About your request for ${placeName}`,
    preview: approved ? "Your business page is ready." : "We couldn’t approve it this time.",
    title: approved ? "Your place is ready." : "We couldn’t approve your request.",
    text: !approved
      ? `You asked to manage ${placeName} on LetsGoo. Our answer: ${answered.answer}`
      : answered.proposal && place!.published
        ? `We confirmed your business. ${placeName} is on LetsGoo now, and people can find it in search. You can change its page whenever you like.`
        : place!.published
          ? `You can now update the photos, hours, prices and contact details of ${placeName}. Your changes show straight away.`
          : `You can now add the photos, hours, prices and contact details of ${placeName}. We’ll publish the page once it’s complete.`,
    action: approved ? "Open my business" : "See my requests",
    link: `${env().BETTER_AUTH_URL}/business`,
    ignore: "You received this email because you asked to manage a place on LetsGoo.",
  });
  return { ...answered, email };
}
