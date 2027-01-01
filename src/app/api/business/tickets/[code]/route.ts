import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { scan, ticketCode } from "@/server/services/tickets";

export const GET = route<{ code: string }>(async (request, { code }) =>
  scan(await requireUser(request), ticketCode.parse(code)),
);
