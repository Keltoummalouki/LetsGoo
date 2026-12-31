import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { closeDay, openDay } from "@/server/services/offers";

type Day = { id: string; day: string };
export const PUT = route<Day>(async (request, { id, day }) =>
  closeDay(await requireUser(request), z.uuid().parse(id), z.iso.date().parse(day)),
);
export const DELETE = route<Day>(async (request, { id, day }) =>
  openDay(await requireUser(request), z.uuid().parse(id), z.iso.date().parse(day)),
);
