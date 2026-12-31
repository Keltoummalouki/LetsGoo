import { query, route } from "@/server/http";
import { search, searchSchema } from "@/server/services/catalog";

export const GET = route((request) =>
  search(searchSchema.parse(Object.fromEntries(query(request)))),
);
