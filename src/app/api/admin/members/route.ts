import { requireAdmin } from "@/server/auth";
import { query, route } from "@/server/http";
import { listMembers, membersQuery } from "@/server/services/admin";

export const GET = route(async (request) => {
  await requireAdmin(request);
  return listMembers(membersQuery.parse(Object.fromEntries(query(request))));
});
