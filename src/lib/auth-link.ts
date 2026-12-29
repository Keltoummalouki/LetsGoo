export type AuthLink = "recovery" | "invalid" | null;

// Supabase email links return to the site with their outcome in the URL hash.
export function readAuthLink(hash: string): AuthLink {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.get("error") || params.get("error_code")) return "invalid";
  return params.get("type") === "recovery" ? "recovery" : null;
}
