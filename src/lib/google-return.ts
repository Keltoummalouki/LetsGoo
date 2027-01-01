// Google sign-in leaves the site and comes back, so this tab remembers why it left.
export type GoogleVisit = {
  // The version of the terms shown beside the button.
  terms?: string;
  // They were signing in as a business owner.
  business?: boolean;
  // The account someone is about to delete, once Google confirms it is them.
  deleting?: string;
};
const key = "letsgoo-google";
export function rememberGoogle(visit: GoogleVisit) {
  try {
    sessionStorage.setItem(key, JSON.stringify(visit));
  } catch {
    // Without storage people still sign in. They only have to repeat a deletion.
  }
}
export function readGoogle(): GoogleVisit | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
export function forgetGoogle() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Nothing was stored.
  }
}
