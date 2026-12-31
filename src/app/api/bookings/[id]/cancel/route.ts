import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { cancelOwnBooking } from "@/server/services/bookings";

export const POST = route<{ id: string }>(async (request, { id }) =>
  cancelOwnBooking(await requireUser(request), z.uuid().parse(id)),
);
