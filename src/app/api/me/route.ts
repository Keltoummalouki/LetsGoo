import { currentUser } from "@/server/auth";
import { route } from "@/server/http";
import { savedPlaces } from "@/server/services/members";

export const GET = route(async (request) => {
  const user = await currentUser(request);
  return { user, saved: user ? await savedPlaces(user) : [] };
});
