export type AuthLink = "recovery" | "invalid" | "google" | null;

// Email links and Google return to the account page with their outcome in the address.
export function readAuthLink(search: string, fromGoogle = false): AuthLink {
  const params = new URLSearchParams(search);
  if (params.get("error")) return fromGoogle ? "google" : "invalid";
  return params.get("token") ? "recovery" : null;
}
// The address without that outcome: a reset token must not stay in the history.
export function withoutOutcome(search: string) {
  const params = new URLSearchParams(search);
  for (const name of ["token", "error", "error_description", "state"]) params.delete(name);
  return params.size ? `?${params}` : "";
}
