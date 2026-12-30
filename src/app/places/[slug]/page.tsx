import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceView } from "@/components/place-view";
import { defaultCity, type Place } from "@/lib/data";
import { shareImage, shareText } from "@/lib/site";
import { supabase } from "@/lib/supabase";

type Props = { params: Promise<{ slug: string }> };

// Row-level security limits this signed-out read to published places.
// null: no such place. undefined: we could not tell, so the browser decides.
const findPlace = cache(async (slug: string) => {
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from("places")
    .select("*")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle<Place>();
  return error ? undefined : data;
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await findPlace((await params).slug);
  if (place === undefined) return {};
  if (place === null) notFound();
  const { summary, illustrative } = shareText(place.description);
  const description =
    summary || `${place.category} in ${place.neighborhood}, ${place.city ?? defaultCity}.`;
  const url = `/places/${place.slug}`;
  return {
    title: `${place.name} — LetsGoo`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "LetsGoo",
      title: place.name,
      description,
      url,
      images: [
        {
          url: shareImage(place.image),
          alt: illustrative ? "Illustrative photo" : place.name,
        },
      ],
    },
  };
}
export default async function PlacePage({ params }: Props) {
  const { slug } = await params;
  const place = await findPlace(slug);
  if (place === null) notFound();
  return <PlaceView slug={slug} initialPlace={place} />;
}
