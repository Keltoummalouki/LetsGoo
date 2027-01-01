import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { activatePass } from "@/server/services/passes";

export const POST = route<{ id: string }>(async (request, { id }) =>
  activatePass(await requireUser(request), z.uuid().parse(id)),
);
