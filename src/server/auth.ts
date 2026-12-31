import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { accounts, rateLimits, sessions, users, verifications } from "./db/schema";
import { sendEmail, type Email } from "./email";
import { env } from "./env";
import { AppError } from "./errors";

// Not awaited: a slower answer would reveal which emails have an account.
const post = (email: Email) =>
  void sendEmail(email).catch((error) => console.error("Email not sent:", error.message));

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
      sendResetPassword: async ({ user, url }) =>
        post({
          to: user.email,
          subject: "Reset your password",
          text: "Use this link to choose a new LetsGoo password. If you didn’t ask for it, ignore this email.",
          link: url,
          action: "Choose a new password",
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) =>
        post({
          to: user.email,
          subject: "Confirm your email address",
          text: "Welcome to LetsGoo! Confirm your email address to open your account.",
          link: url,
          action: "Confirm my email",
        }),
    },
    ...(GOOGLE_CLIENT_ID &&
      GOOGLE_CLIENT_SECRET && {
        socialProviders: {
          google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET },
        },
      }),
    user: {
      additionalFields: {
        // input: false means nobody can set these for themselves.
        role: { type: "string", input: false, defaultValue: "member" },
        suspendedAt: { type: "date", input: false, required: false },
        lastSignInAt: { type: "date", input: false, required: false },
        termsVersion: { type: "string", required: false },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          if ((user as { role?: string }).role === "admin")
            throw new APIError("FORBIDDEN", {
              message: "Administrator accounts cannot be deleted here.",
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
