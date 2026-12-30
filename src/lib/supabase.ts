import { createClient } from "@supabase/supabase-js";
import { readAuthLink } from "./auth-link";
import { forgetGoogle, readGoogle, rememberGoogle, type GoogleVisit } from "./google-return";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// Read before creating the client, which clears the hash once it has signed in.
export const authLink =
  typeof window === "undefined"
    ? null
    : readAuthLink(window.location.hash, !!readGoogle());
export const supabase = url && key ? createClient(url, key) : null;

// Opens Google, which returns to the account page. Resolves to what went wrong, if anything.
export async function continueWithGoogle(visit: GoogleVisit, email?: string) {
  if (!supabase || !url || !key) return "Accounts aren’t available right now.";
  try {
    // Supabase answers with a bare error page when Google is switched off, so ask first.
    const reply = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    if (!reply.ok) throw new Error();
    if (!(await reply.json()).external?.google)
      return "Google sign-in isn’t available yet. Please use your email instead.";
    rememberGoogle(visit);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/account",
        queryParams: email ? { login_hint: email } : { prompt: "select_account" },
      },
    });
    if (!error) return "";
    forgetGoogle();
    return error.message;
  } catch {
    forgetGoogle();
    return "Couldn’t reach the server. Check your connection and try again.";
  }
}
