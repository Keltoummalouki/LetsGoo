import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { enter, enterInput, ticketCode, undoEntry } from "@/server/services/tickets";

export const POST = route<{ code: string }>(async (request, { code }) =>
  enter(await requireUser(request), ticketCode.parse(code), await readBody(request, enterInput)),
);
export const DELETE = route<{ code: string }>(async (request, { code }) =>
  undoEntry(await requireUser(request), ticketCode.parse(code)),
);
