import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { AppError, notFound } from "@/server/errors";
import { query, readBody, route } from "@/server/http";
import { resources, type Resource } from "@/server/services/admin";

type Params = { resource: string };
// Rows are named in the query (?id=, ?name=, ?city=), because names can hold any character.
async function open<K extends keyof Resource>(request: Request, { resource }: Params, action: K) {
  await requireAdmin(request);
  if (!Object.hasOwn(resources, resource)) throw notFound("Page");
  const run = resources[resource][action];
  if (!run) throw new AppError(405, "not_allowed", "That can’t be done here.");
  return run;
}
export const GET = route<Params>(async (request, params) =>
  (await open(request, params, "list"))(),
);
export const POST = route<Params>(async (request, params) =>
  (await open(request, params, "create"))(await readBody(request, z.unknown())),
);
export const PATCH = route<Params>(async (request, params) =>
  (await open(request, params, "update"))(query(request), await readBody(request, z.unknown())),
);
export const DELETE = route<Params>(async (request, params) =>
  (await open(request, params, "remove"))(query(request)),
);
