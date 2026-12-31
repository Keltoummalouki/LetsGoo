import { route } from "@/server/http";
import { candidates } from "@/server/services/catalog";

export const GET = route(candidates);
