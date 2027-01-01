import { z } from "zod";
import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { changePlan, planChange, removePlan } from "@/server/services/passes";

export const PATCH = route<{ id: string }>(async (request, { id }) =>
  changePlan(await requireUser(request), z.uuid().parse(id), await readBody(request, planChange)),
);
export const DELETE = route<{ id: string }>(async (request, { id }) =>
  removePlan(await requireUser(request), z.uuid().parse(id)),
);
