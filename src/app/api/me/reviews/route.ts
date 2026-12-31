import { requireUser } from "@/server/auth";
import { query, route } from "@/server/http";
import { ownReviews, ownReviewsQuery } from "@/server/services/members";

export const GET = route(async (request) =>
  ownReviews(
    await requireUser(request),
    ownReviewsQuery.parse(Object.fromEntries(query(request))),
  ),
);
