import { requireUser } from "@/server/auth";
import { query, readBody, route } from "@/server/http";
import { placeReviews, reviewsQuery } from "@/server/services/catalog";
import { newReviewInput, writeReview } from "@/server/services/members";

export const GET = route((request) =>
  placeReviews(reviewsQuery.parse(Object.fromEntries(query(request)))),
);
export const POST = route(async (request) =>
  writeReview(await requireUser(request), await readBody(request, newReviewInput)),
);
