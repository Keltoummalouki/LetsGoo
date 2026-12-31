import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { answerRequest, decisionInput } from "@/server/services/requests";

export const PATCH = route<{ id: string }>(async (request, { id }) => {
  await requireAdmin(request);
  return answerRequest(z.uuid().parse(id), await readBody(request, decisionInput));
});
