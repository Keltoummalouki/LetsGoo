import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { ownBookings } from "@/server/services/bookings";

export const GET = route(async (request) => ownBookings(await requireUser(request)));
