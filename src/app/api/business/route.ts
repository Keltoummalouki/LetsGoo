import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { business, changeProfile, profileInput } from "@/server/services/business";

export const GET = route(async (request) => business(await requireUser(request)));
export const PATCH = route(async (request) =>
  changeProfile(await requireUser(request), await readBody(request, profileInput)),
);
