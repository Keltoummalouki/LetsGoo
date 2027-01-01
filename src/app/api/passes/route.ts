import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { passInput, takePass } from "@/server/services/passes";

export const POST = route(async (request) =>
  takePass(await requireUser(request), await readBody(request, passInput)),
);
