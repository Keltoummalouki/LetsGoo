import "server-only";
import type { z } from "zod";
import { AppError, errorResponse } from "./errors";

export const reading = new Set(["GET", "HEAD"]);
const maxBody = 100_000;

// Another site must not be able to act with a visitor's session.
function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host)
    throw new AppError(403, "wrong_origin", "This request came from another site.");
}
// Wraps every handler, so each one answers problems the same way.
export function route<P = Record<string, never>>(
  handler: (request: Request, params: P) => Promise<unknown>,
) {
  return async (request: Request, context: { params: Promise<P> }) => {
    try {
      if (!reading.has(request.method)) checkOrigin(request);
      const result = await handler(request, await context.params);
      const headers = { "Cache-Control": "no-store" };
      return result === undefined
        ? new Response(null, { status: 204, headers })
        : Response.json(result, { headers });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
export async function readBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T>> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError(415, "not_json", "Send JSON.");
  const text = await request.text();
  if (text.length > maxBody) throw new AppError(413, "too_large", "That is too much data.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new AppError(400, "invalid", "The JSON could not be read.");
  }
  return schema.parse(body);
}
export const query = (request: Request) => new URL(request.url).searchParams;
