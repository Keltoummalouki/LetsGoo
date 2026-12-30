import { canOptimize } from "./image-source";

export const siteUrl = "https://letsgoo.keltoummalouki.com";
const defaultImage = "/images/hassan-ii-mosque.webp";

// Descriptions end with photo credits, which only make sense on the page. Keep
// saying when the photo shows somewhere else, because the preview shows it too.
export function shareText(description: string) {
  const [summary, credit = ""] = description.split(
    /\s+(?=(?:Illustrative p|P)hotos?\b[^.]*:)/,
  );
  const illustrative = credit.startsWith("Illustrative");
  return {
    summary: summary.trim() + (illustrative ? " Illustrative photo." : ""),
    illustrative,
  };
}

// WhatsApp and Facebook skip very large photos, so send the resized copy.
export function shareImage(src = "") {
  const image = src || defaultImage;
  return canOptimize(image)
    ? `/_next/image?url=${encodeURIComponent(image)}&w=1200&q=75`
    : image;
}
