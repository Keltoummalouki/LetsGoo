import { route } from "@/server/http";
import { offers } from "@/server/services/catalog";

export const GET = route(offers);
