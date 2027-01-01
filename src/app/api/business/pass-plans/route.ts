import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { addPlan, ownPlans, planInput } from "@/server/services/passes";

export const GET = route(async (request) => ownPlans(await requireUser(request)));
export const POST = route(async (request) =>
  addPlan(await requireUser(request), await readBody(request, planInput)),
);
