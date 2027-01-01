import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { readBody, route } from "@/server/http";
import { premiumHistory, premiumInput, setPremium } from "@/server/services/premium";

type Params = { id: string };
export const GET = route<Params>(async (request, { id }) => {
  await requireAdmin(request);
  return premiumHistory(z.uuid().parse(id));
});
export const PUT = route<Params>(async (request, { id }) => {
  const admin = await requireAdmin(request);
  return setPremium(admin.id, z.uuid().parse(id), await readBody(request, premiumInput));
});
