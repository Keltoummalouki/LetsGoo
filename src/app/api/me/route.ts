import { accountOf, currentUser } from "@/server/auth";
import { route } from "@/server/http";
import { savedPlaces } from "@/server/services/members";

export const GET = route(async (request) => {
  const user = await currentUser(request, { renew: true });
  if (!user) return { user: null, saved: [] };
  const [account, saved] = await Promise.all([accountOf(user), savedPlaces(user)]);
  return { user: account, saved };
});
