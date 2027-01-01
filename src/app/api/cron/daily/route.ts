import { requireCron } from "@/server/cron";
import { route } from "@/server/http";
import { remindPremium } from "@/server/services/premium";
import { forgetVisitors } from "@/server/services/views";

// Vercel calls this once a day, as vercel.json says, and it only calls with GET.
export const GET = route(async (request) => {
  requireCron(request);
  await forgetVisitors();
  return remindPremium();
});
