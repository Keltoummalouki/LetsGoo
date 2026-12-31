import { route } from "@/server/http";
import { facets } from "@/server/services/catalog";

export const GET = route(facets);
