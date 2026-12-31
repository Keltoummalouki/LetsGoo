import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { saveOwnPhoto } from "@/server/services/business";

// The request body is the photo itself.
export const POST = route(async (request) => saveOwnPhoto(await requireUser(request), request));
