import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";
import { slugs } from "@/server/services/catalog";

// Built on request, so a newly published place is listed straight away.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/explore", "/plan", "/spin", "/deals", "/about", "/business"].map((path) => ({
    url: siteUrl + path,
  }));
  // An error tells crawlers to retry. A short list would look like removed pages.
  const places = await slugs();
  return [...pages, ...places.map((slug) => ({ url: `${siteUrl}/places/${slug}` }))];
}
