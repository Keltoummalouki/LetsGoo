import { z } from "zod";
import { requireUser } from "@/server/auth";
import { query, route } from "@/server/http";
import { timesQuery } from "@/server/services/bookings";
import { ownTimes } from "@/server/services/offers";

export const GET = route<{ id: string }>(async (request, { id }) =>
  ownTimes(
    await requireUser(request),
    z.uuid().parse(id),
    timesQuery.parse(Object.fromEntries(query(request))),
  ),
);
