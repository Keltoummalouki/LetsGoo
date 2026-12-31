import { DrizzleQueryError } from "drizzle-orm/errors";
import { ZodError } from "zod";
import { reportProblem } from "@/lib/monitoring";

// A problem the person asking can understand. Anything else stays on the server.
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new AppError(404, "not_found", `${what} not found.`);

const inUse: [number, string, string] = [
  409,
  "in_use",
  "This is still in use, or refers to something that no longer exists.",
];
const databaseProblems: Record<string, [status: number, code: string, message: string]> = {
  "23505": [409, "already_exists", "That already exists."],
  "23503": inUse,
  // PostgreSQL 18 has its own code for "on delete restrict".
  "23001": inUse,
  "23514": [400, "invalid", "Some values are not allowed."],
};
type Problem = { code: string; message: string; fields?: Record<string, string> };

export async function errorResponse(error: unknown) {
  const reply = (status: number, problem: Problem) =>
    Response.json({ error: problem }, { status, headers: { "Cache-Control": "no-store" } });
  if (error instanceof AppError)
    return reply(error.status, { code: error.code, message: error.message });
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
    return reply(400, { code: "invalid", message: "Check the values you sent.", fields });
  }
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  const known = databaseProblems[(cause as { code?: string } | undefined)?.code ?? ""];
  if (known) return reply(known[0], { code: known[1], message: known[2] });
  // The failed query can hold personal data, so only the cause is kept.
  console.error(cause);
  await reportProblem(cause);
  return reply(500, { code: "server_error", message: "Something went wrong. Please try again." });
}
