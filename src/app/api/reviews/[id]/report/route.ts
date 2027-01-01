import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { reportInput, reportReview } from "@/server/services/members";

export const POST = route<{ id: string }>(async (request, { id }) =>
  reportReview(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, reportInput),
  ),
);
