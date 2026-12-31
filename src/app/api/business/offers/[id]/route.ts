import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { changeOffer, offerChange, removeOffer } from "@/server/services/offers";

export const PATCH = route<{ id: string }>(async (request, { id }) =>
  changeOffer(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, offerChange),
  ),
);
export const DELETE = route<{ id: string }>(async (request, { id }) =>
  removeOffer(await requireUser(request), z.uuid().parse(id)),
);
