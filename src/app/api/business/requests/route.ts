import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { placeRequestInput, requestPlace } from "@/server/services/business";

export const POST = route(async (request) =>
  requestPlace(await requireUser(request), await readBody(request, placeRequestInput)),
);
