import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { cancelOwnPass } from "@/server/services/passes";

export const POST = route<{ id: string }>(async (request, { id }) =>
  cancelOwnPass(await requireUser(request), z.uuid().parse(id)),
);
