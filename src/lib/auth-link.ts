export type AuthLink = "recovery" | "invalid" | "google" | null;

// Supabase email links return to the site with their outcome in the URL hash.
// Google sign-in reports its failures the same way.
export function readAuthLink(hash: string, fromGoogle = false): AuthLink {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.get("error") || params.get("error_code"))
    return fromGoogle ? "google" : "invalid";
  return params.get("type") === "recovery" ? "recovery" : null;
}
