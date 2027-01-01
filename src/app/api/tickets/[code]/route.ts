import { route } from "@/server/http";
import { ticket, ticketCode } from "@/server/services/tickets";

export const GET = route<{ code: string }>(async (_request, { code }) =>
  ticket(ticketCode.parse(code)),
);
