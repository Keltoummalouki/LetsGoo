import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { ownPasses } from "@/server/services/passes";

export const GET = route(async (request) => ownPasses(await requireUser(request)));
