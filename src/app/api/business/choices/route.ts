import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { choices } from "@/server/services/business";

export const GET = route(async (request) => {
  await requireUser(request);
  return choices();
});
