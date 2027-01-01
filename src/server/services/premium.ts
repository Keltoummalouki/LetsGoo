import "server-only";
import { and, between, desc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { dayText } from "@/lib/booking";
import { casablancaDate } from "@/lib/deal-schedule";
import { legal } from "@/lib/legal";
import { getDb } from "../db/client";
import { owners, premiumChanges, users } from "../db/schema";
import { sendEmail } from "../email";
import { env } from "../env";
import { notFound } from "../errors";

// Premium is paid for outside the site, so every change says who made it and what was paid.
// The routes check that an administrator is asking.

export const premiumInput = z
  .strictObject({
    // The last day. null switches it off.
    until: z.iso
      .date()
      .refine((day) => day >= casablancaDate(), "Choose today or a later day.")
      .nullable(),
    paid: z.number().min(0).max(1_000_000).nullable(),
  })
  .refine(({ until, paid }) => (until === null) === (paid === null), {
    path: ["paid"],
    message: "Say what was paid when you switch premium on, or 0 if it was free.",
  });

export async function setPremium(
  adminId: string,
  ownerId: string,
  { until, paid }: z.infer<typeof premiumInput>,
) {
  return getDb().transaction(async (tx) => {
    // Two administrators take turns, so the history ends with what the owner has.
    const [owner] = await tx
      .select({ premium_until: owners.premium_until })
      .from(owners)
      .where(eq(owners.id, ownerId))
      .for("update");
    if (!owner) throw notFound("Owner");
    // Already off: nothing happened, so there is nothing to note.
    if (until || owner.premium_until) {
      await tx.update(owners).set({ premium_until: until }).where(eq(owners.id, ownerId));
      await tx.insert(premiumChanges).values({
        owner_id: ownerId,
        changed_by: adminId,
        until,
        paid,
        // now() is when the transaction began, which can be before the one it waited for.
        created_at: sql`clock_timestamp()`,
      });
    }
    return { premium_until: until };
  });
}

const shown = 20;
export async function premiumHistory(ownerId: string) {
  return getDb()
    .select({
      id: premiumChanges.id,
      until: premiumChanges.until,
      paid: premiumChanges.paid,
      created_at: premiumChanges.created_at,
      // null once that administrator's account is gone.
      changed_by: users.email,
    })
    .from(premiumChanges)
    .leftJoin(users, eq(users.id, premiumChanges.changed_by))
    .where(eq(premiumChanges.owner_id, ownerId))
    .orderBy(desc(premiumChanges.created_at), premiumChanges.id)
    .limit(shown);
}

const reminderDays = 7;
// Keeps one run short. Whoever is left is still due the next day.
const remindersPerRun = 100;
// Writes to businesses whose premium ends within a week, once for each last day.
export async function remindPremium() {
  const db = getDb();
  const lastDay = casablancaDate(new Date(Date.now() + reminderDays * 86_400_000));
  const due = and(
    between(owners.premium_until, casablancaDate(), lastDay),
    sql`${owners.premium_reminded_for} is distinct from ${owners.premium_until}`,
    isNotNull(owners.user_id),
    eq(owners.suspended, false),
  );
  const waiting = await db
    .select({ id: owners.id, account: users.email })
    .from(owners)
    .innerJoin(users, eq(users.id, owners.user_id))
    .where(due)
    .orderBy(owners.premium_until, owners.id)
    .limit(remindersPerRun);
  const result = { sent: 0, failed: 0 };
  // One at a time: the email service limits how fast we send.
  for (const { id, account } of waiting) {
    // Noted before sending, so two runs at once cannot both write to them.
    const [owner] = await db
      .update(owners)
      .set({ premium_reminded_for: owners.premium_until })
      .where(and(eq(owners.id, id), due))
      .returning({ name: owners.name, email: owners.email, until: owners.premium_until });
    if (!owner) continue;
    try {
      await sendEmail(owner.email || account, reminder(owner.name, owner.until!));
      result.sent++;
    } catch (error) {
      // Tomorrow's run tries again.
      await db.update(owners).set({ premium_reminded_for: null }).where(eq(owners.id, id));
      console.error("Premium reminder not sent:", error instanceof Error ? error.message : error);
      result.failed++;
    }
  }
  return result;
}
function reminder(name: string, until: string) {
  const day = dayText(until);
  return {
    subject: `Your premium ends on ${day}`,
    preview: "Renew it to keep your badge and your place at the top.",
    title: "Your premium ends soon.",
    text: `Premium for ${name} ends on ${day}. After that day, your places lose their badge and no longer come first when people explore. To renew it, ${
      legal.contactEmail ? `write to us at ${legal.contactEmail}` : "contact us"
    } before then.`,
    action: "Open my business",
    link: `${env().BETTER_AUTH_URL}/business`,
    ignore: "You received this email because your business is premium on LetsGoo.",
  };
}
