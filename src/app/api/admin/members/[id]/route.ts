import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { removeMember, setSuspended, suspensionInput } from "@/server/services/admin";

export const PATCH = route<{ id: string }>(async (request, { id }) => {
  await requireAdmin(request);
  await setSuspended(z.uuid().parse(id), await readBody(request, suspensionInput));
});
export const DELETE = route<{ id: string }>(async (request, { id }) => {
  await requireAdmin(request);
  await removeMember(z.uuid().parse(id));
});
