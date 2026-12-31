import { requireUser } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { book, bookingInput } from "@/server/services/bookings";

export const POST = route(async (request) =>
  book(await requireUser(request), await readBody(request, bookingInput)),
);
