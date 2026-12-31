import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { cancelForGuest, cancelInput } from "@/server/services/offers";

export const POST = route<{ id: string }>(async (request, { id }) =>
  cancelForGuest(
    await requireUser(request),
    z.uuid().parse(id),
    await readBody(request, cancelInput),
  ),
);
