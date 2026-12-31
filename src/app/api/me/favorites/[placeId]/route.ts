import { z } from "zod";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { savePlace, unsavePlace } from "@/server/services/members";

type Params = { placeId: string };
export const PUT = route<Params>(async (request, { placeId }) =>
  savePlace(await requireUser(request), z.uuid().parse(placeId)),
);
export const DELETE = route<Params>(async (request, { placeId }) =>
  unsavePlace(await requireUser(request), z.uuid().parse(placeId)),
);
