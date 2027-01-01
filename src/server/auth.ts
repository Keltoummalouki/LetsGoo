import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { asc, eq } from "drizzle-orm";
import { after } from "next/server";
import type { Account } from "@/lib/account";
import { getDb } from "./db/client";
import { accounts, owners, rateLimits, sessions, users, verifications } from "./db/schema";
import { postEmail } from "./email";
import { env } from "./env";
import { AppError } from "./errors";
import { isExpected } from "./services/business";
import { line, phone } from "./services/place-input";

const resetEmail = {
  subject: "Reset your password",
  preview: "Choose a new password for your LetsGoo account.",
  title: "Choose a new password.",
  text: "We received a request to reset the password for your LetsGoo account. Use the button below to choose a new one.",
  action: "Reset my password",
  ignore: "If you didn’t ask for this, you can ignore this email. Your password won’t change.",
};
const finishEmail = {
  subject: "Finish creating your account",
  preview: "Choose a password and your LetsGoo account is ready.",
  title: "One step left.",
  text: "Your LetsGoo account isn’t confirmed yet. Use the button below to choose your password. This also confirms your email.",
  action: "Choose my password",
  ignore: "If you didn’t sign up for LetsGoo, you can ignore this email.",
};

function createAuth() {
  const db = getDb();
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env();
  return betterAuth({
    appName: "LetsGoo",
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    advanced: { database: { generateId: "uuid" } },
    // Kept in the database, because each server instance has its own memory.
    rateLimit: { enabled: process.env.AUTH_RATE_LIMIT !== "off", storage: "database" },
    // Deleting an account without a password needs a sign-in this recent.
    session: { freshAge: 5 * 60 },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      // The link reached their inbox, so the address is theirs.
      onPasswordReset: async ({ user }) => {
        await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
      },
      // The page answers the same whether or not the account exists. Only the inbox tells.
      onExistingUserSignUp: async ({ user }) =>
        after(async () => {
          // They choose the password again: someone else may have picked the first one.
          if (!user.emailVerified)
            await getAuth().api.requestPasswordReset({
              body: { email: user.email, redirectTo: "/account" },
            });
          else
            postEmail(user.email, {
              subject: "You already have an account",
              preview: "Sign in to LetsGoo with this email.",
              title: "You’re already one of us.",
              text: "Someone tried to create a LetsGoo account with this email, but it already has one. Sign in the way you usually do, or choose “Forgot your password?” on that page.",
              action: "Sign in",
              link: `${BETTER_AUTH_URL}/account`,
              ignore: "If that wasn’t you, you can ignore this email. Nothing has changed.",
            });
        }),
      sendResetPassword: async ({ user, url }) =>
        postEmail(user.email, {
          ...(user.emailVerified ? resetEmail : finishEmail),
          link: url,
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) =>
        postEmail(user.email, {
          subject: "Confirm your email address",
          preview: "One tap and your LetsGoo account is ready.",
          title: "Make yourself at home.",
          text: "Confirm your email to finish creating your LetsGoo account. Then save the places you love and share what’s worth knowing.",
          action: "Confirm my email",
          link: url,
          ignore: "If you didn’t sign up for LetsGoo, you can ignore this email.",
        }),
    },
    ...(GOOGLE_CLIENT_ID &&
      GOOGLE_CLIENT_SECRET && {
        socialProviders: {
          google: {
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET,
            prompt: "select_account",
          },
        },
      }),
    user: {
      additionalFields: {
        // input: false means nobody can set these for themselves.
        role: { type: "string", input: false, defaultValue: "member" },
        suspendedAt: { type: "date", input: false, required: false },
        lastSignInAt: { type: "date", input: false, required: false },
        termsVersion: { type: "string", required: false },
        businessName: { type: "string", required: false, validator: { input: line(120).min(1) } },
        phone: { type: "string", required: false, validator: { input: phone } },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          if ((user as { role?: string }).role === "admin")
            throw new APIError("FORBIDDEN", {
              message: "Administrator accounts cannot be deleted here.",
            });
          if (await isExpected(user.id))
            throw new APIError("CONFLICT", {
              code: "HAS_BOOKINGS",
              message: "People still have bookings or passes at your places. Cancel those first.",
            });
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async ({ userId }) => {
            const [user] = await db
              .select({ suspendedAt: users.suspendedAt })
              .from(users)
              .where(eq(users.id, userId));
            if (user?.suspendedAt)
              throw new APIError("FORBIDDEN", { message: "This account is suspended." });
          },
          after: async ({ userId }) => {
            await db.update(users).set({ lastSignInAt: new Date() }).where(eq(users.id, userId));
          },
        },
      },
    },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export const getAuth = () => (auth ??= createAuth());

export type Actor = { id: string; email: string; name: string; admin: boolean };

// Asks the database every time, so a suspension or a lost role counts at once.
export async function currentUser(request: Request): Promise<Actor | null> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session || session.user.suspendedAt) return null;
  const { id, email, name, role } = session.user;
  return { id, email, name, admin: role === "admin" };
}
// What people see about their own account.
export async function accountOf({ id }: Actor): Promise<Account> {
  const db = getDb();
  const [[user], ways, business] = await Promise.all([
    db.select().from(users).where(eq(users.id, id)),
    db
      .select({ provider: accounts.providerId })
      .from(accounts)
      .where(eq(accounts.userId, id))
      .orderBy(asc(accounts.createdAt)),
    db.$count(owners, eq(owners.user_id, id)),
  ]);
  return {
    id,
    email: user.email,
    name: user.name,
    admin: user.role === "admin",
    business: business > 0,
    created_at: user.createdAt.toISOString(),
    terms_version: user.termsVersion,
    business_name: user.businessName,
    phone: user.phone,
    providers: ways.map((way) => way.provider),
  };
}
export async function requireUser(request: Request) {
  const user = await currentUser(request);
  if (!user) throw new AppError(401, "signed_out", "Sign in to continue.");
  return user;
}
export async function requireAdmin(request: Request) {
  const user = await requireUser(request);
  if (!user.admin) throw new AppError(403, "not_allowed", "Only administrators can do that.");
  return user;
}
