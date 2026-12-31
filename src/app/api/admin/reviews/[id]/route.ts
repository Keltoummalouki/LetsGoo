import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { moderateReview, moderationInput } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async (request, { id }) => {
  await requireAdmin(request);
  return moderateReview(z.uuid().parse(id), await readBody(request, moderationInput));
});
