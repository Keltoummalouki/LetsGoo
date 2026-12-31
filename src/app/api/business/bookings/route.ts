import { requireUser } from "@/server/auth";
import { query, readBody, route } from "@/server/http";
import { ownBookingInput } from "@/server/services/bookings";
import { addOwnBooking, bookingsQuery, placeBookings } from "@/server/services/offers";

export const GET = route(async (request) =>
  placeBookings(
    await requireUser(request),
    bookingsQuery.parse(Object.fromEntries(query(request))),
  ),
);
export const POST = route(async (request) =>
  addOwnBooking(await requireUser(request), await readBody(request, ownBookingInput)),
);
