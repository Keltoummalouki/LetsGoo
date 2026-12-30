export type ImageHost = { hostname: string; pathname: string };

// Hosts the image optimizer may fetch from. next.config.ts reads the same list.
export function imageHosts(
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
): ImageHost[] {
  const hosts = [
    { hostname: "thumb.wikimedia.org", pathname: "/wikipedia/commons/" },
    { hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/" },
    { hostname: "images.unsplash.com", pathname: "/" },
  ];
  if (supabaseUrl && URL.canParse(supabaseUrl))
    hosts.push({
      hostname: new URL(supabaseUrl).hostname,
      pathname: "/storage/v1/object/public/place-images/",
    });
  return hosts;
}
const hosts = imageHosts();

// Admins can paste an image URL from any site. Those load directly instead,
// because the optimizer rejects hosts it does not know.
export function canOptimize(src: string, allowed = hosts) {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  if (!URL.canParse(src)) return false;
  const { protocol, port, hostname, pathname } = new URL(src);
  return (
    protocol === "https:" &&
    !port &&
    allowed.some((h) => h.hostname === hostname && pathname.startsWith(h.pathname))
  );
}
