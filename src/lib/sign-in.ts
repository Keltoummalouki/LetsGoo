import { send, type Problem } from "./api";
import { readAuthLink } from "./auth-link";
import { forgetGoogle, readGoogle, rememberGoogle, type GoogleVisit } from "./google-return";
import { termsVersion } from "./legal";
import { accountHref } from "./return-path";
import { adminLogin } from "./roles";

// Read once, before the address is cleaned.
const onAccountPage = typeof window !== "undefined" && window.location.pathname === "/account";
export const authLink = onAccountPage ? readAuthLink(window.location.search, !!readGoogle()) : null;
const resetToken = onAccountPage ? new URLSearchParams(window.location.search).get("token") : null;

const back = "/account";
export const offline = "Couldn’t reach the server. Check your connection and try again.";
// Resolves to what went wrong, if anything.
async function ask(path: string, body: unknown, say: Record<string, string> = {}) {
  try {
    const { error } = await send("POST", `/auth${path}`, body);
    return error ? describe(error, say) : "";
  } catch {
    return offline;
  }
}
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email or password isn’t right.",
  EMAIL_NOT_VERIFIED: "Confirm your email first. We’ve just sent you a new link.",
  INVALID_TOKEN: "That email link is invalid or has expired. Request a new one.",
  "429": "Too many tries. Wait a minute, then try again.",
};
const describe = ({ code, message }: Problem, say: Record<string, string>) =>
  say[code] ?? messages[code] ?? message;

// Both can send a confirmation email. Its link may open on another device, so it carries the page to go to.
export const signIn = (email: string, password: string, next: string) =>
  ask("/sign-in/email", { email, password, callbackURL: accountHref(next) });
// The server recognises this page by its address, and refuses everyone but administrators.
export const signInAdmin = (email: string, password: string) =>
  ask("/sign-in/email", { email, password, callbackURL: adminLogin });
export type NewAccount = {
  name: string;
  email: string;
  password: string;
  // Only from business owners.
  businessName?: string;
  phone?: string;
};
export const signUp = (account: NewAccount, next: string) =>
  ask("/sign-up/email", { ...account, termsVersion, callbackURL: accountHref(next) });
export const requestReset = (email: string) =>
  ask("/request-password-reset", { email, redirectTo: back });
export const resetPassword = (newPassword: string) =>
  ask("/reset-password", { newPassword, token: resetToken });
export const signOut = () => ask("/sign-out", {});
export const acceptTerms = (version: string) => ask("/update-user", { termsVersion: version });

export const tooLate = "Confirm it’s you again to delete your account.";
export const deleteOwnAccount = (password?: string) =>
  ask("/delete-user", password ? { password } : {}, {
    INVALID_PASSWORD: "That password isn’t right.",
    SESSION_EXPIRED: tooLate,
  });

// Opens Google, which returns to the account page. Resolves to what went wrong, if anything.
export async function continueWithGoogle(visit: GoogleVisit, email?: string) {
  try {
    const { data, error } = await send<{ url?: string }>("POST", "/auth/sign-in/social", {
      provider: "google",
      callbackURL: back,
      errorCallbackURL: back,
      disableRedirect: true,
      ...(email && { loginHint: email }),
    });
    if (error?.code === "PROVIDER_NOT_FOUND")
      return "Google sign-in isn’t available yet. Please use your email instead.";
    if (error) return describe(error, {});
    if (!data?.url) return "Google sign-in didn’t start. Please try again.";
    rememberGoogle(visit);
    window.location.assign(data.url);
    return "";
  } catch {
    forgetGoogle();
    return offline;
  }
}
