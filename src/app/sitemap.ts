import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";
import { supabase } from "@/lib/supabase";

// Built on request, so a newly published place is listed straight away.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/explore", "/plan", "/spin", "/deals", "/about"].map((path) => ({
    url: siteUrl + path,
  }));
  if (!supabase) return pages;
  const { data, error } = await supabase
    .from("places")
    .select("slug")
    .eq("published", true)
    .order("slug");
  // An error tells crawlers to retry. A short list would look like removed pages.
  if (error) throw new Error(`Sitemap: ${error.message}`);
  return [
    ...pages,
    ...data.map(({ slug }) => ({ url: `${siteUrl}/places/${slug}` })),
  ];
}
