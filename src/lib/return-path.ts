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

export const forBusiness = (path: string) => /^\/business(?![^?#/])/.test(path);
// Where someone goes once signed in, from the page they came from and who they say they are.
export function destination(next: string, business: boolean) {
  if (!business) return forBusiness(next) ? "" : next;
  // Owners also open their guests' tickets.
  return forBusiness(next) || next.startsWith("/tickets/") ? next : "/business";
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
export function forgetPath() {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was stored.
  }
}
export function takeRememberedPath() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    forgetPath();
    return saved?.until > Date.now() ? safePath(saved.path) : "";
  } catch {
    return "";
  }
}
