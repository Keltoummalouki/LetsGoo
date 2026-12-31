import { z } from "zod";
import { getDb } from "@/server/db/client";
import { query, route } from "@/server/http";
import { openOffer, times, timesQuery } from "@/server/services/bookings";

export const GET = route<{ id: string }>(async (request, { id }) =>
  times(
    await openOffer(getDb(), z.uuid().parse(id)),
    timesQuery.parse(Object.fromEntries(query(request))),
    "guest",
  ),
);
