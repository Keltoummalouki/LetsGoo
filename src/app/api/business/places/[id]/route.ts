import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { changeOwnPlace } from "@/server/services/business";
import { ownerPlaceInput } from "@/server/services/place-input";

export const PATCH = route<{ id: string }>(async (request, { id }) =>
  changeOwnPlace(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, ownerPlaceInput),
  ),
);
