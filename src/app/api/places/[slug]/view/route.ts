import { currentUser } from "@/server/auth";
import { route } from "@/server/http";
import { countView } from "@/server/services/views";
import { visitorOf } from "@/server/visitor";

export const POST = route<{ slug: string }>(async (request, { slug }) => {
  const visitor = visitorOf(request);
  if (visitor) await countView(slug, visitor, await currentUser(request));
});
