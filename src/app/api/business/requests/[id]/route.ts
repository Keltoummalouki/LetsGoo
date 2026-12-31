import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { withdrawRequest } from "@/server/services/business";

export const DELETE = route<{ id: string }>(async (request, { id }) =>
  withdrawRequest(await requireUser(request), z.uuid().parse(id)),
);
