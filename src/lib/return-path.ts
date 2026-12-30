// Only pages on this site, so a crafted link cannot send people elsewhere after they sign in.
export function safePath(value: string | null | undefined) {
  const site = "https://site.invalid";
  if (!value?.startsWith("/") || !URL.canParse(value, site)) return "";
  const { origin, pathname, search, hash } = new URL(value, site);
  if (origin !== site || pathname.startsWith("//")) return "";
  return pathname === "/account" ? "" : pathname + search + hash;
}
export function accountHref(from: string) {
  const path = safePath(from);
  return path && path !== "/"
    ? `/account?next=${encodeURIComponent(path)}`
    : "/account";
}

// The confirmation email opens a new tab without the address, so remember it for a while.
const key = "letsgoo-return";
const lifetime = 60 * 60 * 1000;
export function rememberPath(path: string) {
  try {
    localStorage.setItem(key, JSON.stringify({ path, until: Date.now() + lifetime }));
  } catch {
    // Private browsing can refuse storage. People then stay on the account page.
  }
}
export function takeRememberedPath() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    localStorage.removeItem(key);
    return saved?.until > Date.now() ? safePath(saved.path) : "";
  } catch {
    return "";
  }
}
