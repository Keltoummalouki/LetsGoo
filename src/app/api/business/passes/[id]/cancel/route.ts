import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { cancelInput } from "@/server/services/offers";
import { cancelPassFor } from "@/server/services/passes";

export const POST = route<{ id: string }>(async (request, { id }) =>
  cancelPassFor(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, cancelInput),
  ),
);
