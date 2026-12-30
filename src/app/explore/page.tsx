import type { Metadata } from "next";
import { ExploreView } from "@/components/explore-view";
import { exploreHref, readFilters, readPage } from "@/lib/discovery";
import { firstResults } from "@/lib/first-paint";
export const metadata: Metadata = {
  title: "Explore places — LetsGoo",
  description:
    "Search places by city, neighborhood, category, budget and company.",
};
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export default async function ExplorePage({ searchParams }: Props) {
  const given = await searchParams;
  const params = { get: (name: string) => [given[name]].flat()[0] ?? null };
  const filters = readFilters(params);
  const page = readPage(params);
  const data = await firstResults(filters, page);
  return (
    <main id="main" className="page explore-page">
      <ExploreView first={data && { key: exploreHref(filters, page), data }} />
    </main>
  );
}
