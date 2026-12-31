import { route } from "@/server/http";
import { placeBySlug } from "@/server/services/catalog";

export const GET = route<{ slug: string }>((_, { slug }) => placeBySlug(slug));
