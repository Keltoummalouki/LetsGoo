import type { Metadata } from "next";
import { PlaceView } from "@/components/place-view";
import { demoPlaces, type Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type Props = { params: Promise<{ slug: string }> };

// Row-level security limits this signed-out read to published places. When the
// catalog is unreachable the page shows the samples, so the title does too.
async function findPlace(slug: string) {
  const sample = demoPlaces.find((p) => p.slug === slug);
  if (!supabase) return sample;
  const { data, error } = await supabase
    .from("places")
    .select("name, description")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle<Pick<Place, "name" | "description">>();
  if (error) return sample;
  return data;
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await findPlace((await params).slug);
  // undefined: we could not tell, so keep the site title. null: no such place.
  if (place === undefined) return {};
  if (place === null) return { title: "Place not found — LetsGoo" };
  return {
    title: `${place.name} — LetsGoo`,
    ...(place.description.trim() && { description: place.description.trim() }),
  };
}
export default async function PlacePage({ params }: Props) {
  return <PlaceView slug={(await params).slug} />;
}
