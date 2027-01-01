import { requireUser } from "@/server/auth";
import { query, readBody, route } from "@/server/http";
import { passesQuery, placePasses, sellPass, soldPassInput } from "@/server/services/passes";

export const GET = route(async (request) =>
  placePasses(
    await requireUser(request),
    passesQuery.parse(Object.fromEntries(query(request))),
  ),
);
export const POST = route(async (request) =>
  sellPass(await requireUser(request), await readBody(request, soldPassInput)),
);
