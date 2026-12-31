import { requireAdmin } from "@/server/auth";
import { route } from "@/server/http";
import { savePhoto } from "@/server/photos";

// The request body is the photo itself.
export const POST = route(async (request) => {
  await requireAdmin(request);
  return savePhoto(request);
});
