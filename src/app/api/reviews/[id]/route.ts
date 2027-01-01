import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { changeReview, removeReview, reviewInput } from "@/server/services/members";

export const PATCH = route<{ id: string }>(async (request, { id }) =>
  changeReview(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, reviewInput),
  ),
);
export const DELETE = route<{ id: string }>(async (request, { id }) =>
  removeReview(await requireUser(request), z.uuid().parse(id)),
);
