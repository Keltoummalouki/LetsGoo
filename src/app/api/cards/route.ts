import { query, route } from "@/server/http";
import { cardsById, idsSchema } from "@/server/services/catalog";

export const GET = route((request) => cardsById(idsSchema.parse(query(request).get("ids") ?? "")));
