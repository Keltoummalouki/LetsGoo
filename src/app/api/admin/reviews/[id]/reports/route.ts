import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { route } from "@/server/http";
import { dismissReports } from "@/server/services/admin";

export const DELETE = route<{ id: string }>(async (request, { id }) => {
  await requireAdmin(request);
  await dismissReports(z.uuid().parse(id));
});
