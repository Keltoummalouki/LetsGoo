import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { addOffer, offerInput, ownOffers } from "@/server/services/offers";

export const GET = route(async (request) => ownOffers(await requireUser(request)));
export const POST = route(async (request) =>
  addOffer(await requireUser(request), await readBody(request, offerInput)),
);
