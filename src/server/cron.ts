import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "./env";
import { AppError } from "./errors";

const digest = (text: string) => createHash("sha256").update(text).digest();
// Daily jobs have no account. Vercel proves who it is with CRON_SECRET.
export function requireCron(request: Request) {
  const { CRON_SECRET: secret } = env();
  const given = request.headers.get("authorization") ?? "";
  // Without a secret nobody gets in. Equal lengths let the comparison take the same time always.
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`)))
    throw new AppError(401, "not_allowed", "Only the scheduler can do that.");
}
