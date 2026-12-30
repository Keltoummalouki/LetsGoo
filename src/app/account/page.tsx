"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { AccountIntro } from "@/components/account-intro";
import { useCatalog } from "@/components/catalog-provider";
import { DeleteAccount } from "@/components/delete-account";
import { GoogleButton } from "@/components/google-button";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { forgetGoogle, hasPassword, readGoogle } from "@/lib/google-return";
import { legal, termsVersion } from "@/lib/legal";
import { rememberPath, safePath, takeRememberedPath } from "@/lib/return-path";
import "../account.css";
const copy = {
  signin: {
    title: "Welcome back.",
    intro: "Sign in to start your next plan.",
    action: "Sign in",
  },
  signup: {
    title: "Make yourself at home.",
    intro: "Create your LetsGoo account.",
    action: "Create account",
  },
  forgot: {
    title: "Forgot your password?",
    intro: "Enter your email and we’ll send you a link to choose a new one.",
    action: "Send reset link",
  },
};
export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <main id="main" className="page">
          <LoadingSkeleton label="Loading your account" />
        </main>
      }
    >
      <Account />
    </Suspense>
  );
}
function Account() {
  const router = useRouter();
  const next = safePath(useSearchParams().get("next"));
  const {
    user,
    authLink,
    admin,
    setNotice,
    authLoading,
    accountError,
    retryAccount,
  } = useCatalog();
  const [mode, setMode] = useState<keyof typeof copy>("signin"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState({ text: "", error: false });
  // Why this tab went to Google, if it just came back.
  const [google] = useState(() =>
    typeof window === "undefined" ? null : readGoogle(),
  );
  const choosingPassword = !!user && authLink === "recovery";
  // Google can open an account in one step, so note the terms shown beside its button.
  useEffect(() => {
    if (!google || authLoading) return;
    forgetGoogle();
    if (
      user &&
      !authLink &&
      google.terms &&
      user.user_metadata.terms_version !== google.terms
    )
      void supabase?.auth.updateUser({ data: { terms_version: google.terms } });
  }, [google, user, authLoading, authLink]);
  // Someone who came here to save or review something goes back to it once signed in.
  useEffect(() => {
    if (!user || authLoading || authLink) return;
    const remembered = takeRememberedPath();
    if (next || remembered) router.replace(next || remembered);
  }, [user, authLoading, authLink, next, router]);
  function switchMode(next: keyof typeof copy) {
    setMode(next);
    setMessage({ text: "", error: false });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage({ text: "", error: false });
    forgetGoogle();
    try {
      const returnTo = window.location.origin + "/account";
      const { error } = choosingPassword
        ? await supabase.auth.updateUser({ password })
        : mode === "signin"
          ? await supabase.auth.signInWithPassword({ email, password })
          : mode === "signup"
            ? await supabase.auth.signUp({
                email,
                password,
                options: {
                  emailRedirectTo: returnTo,
                  data: { terms_version: termsVersion },
                },
              })
            : await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: returnTo,
              });
      if (error) throw error;
      if (mode === "signup" && !choosingPassword && next) rememberPath(next);
      // The reset reply never reveals whether an account exists.
      setMessage({
        error: false,
        text: choosingPassword
          ? "Your new password is saved. You’re signed in."
          : {
              signin: "You’re signed in. Your next outing is waiting.",
              signup:
                "Account created. Check your email if confirmation is required.",
              forgot:
                "If that email has an account, a reset link is on its way. Check your spam folder too.",
            }[mode],
      });
      if (choosingPassword) setMode("signin");
      setPassword("");
    } catch (e) {
      setMessage({
        error: true,
        text:
          e instanceof Error
            ? e.message
            : "Something went wrong. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }
  const feedback = message.text && (
    <p
      role={message.error ? "alert" : "status"}
      className={message.error ? "form-message is-error" : "form-message"}
    >
      {message.text}
    </p>
  );
  return (
    <main id="main" className="page account-page">
      <AccountIntro />
      <section className="account-panel">
        {authLoading ? (
          <LoadingSkeleton label="Loading your account" />
        ) : choosingPassword ? (
          <>
            <h2>Choose a new password.</h2>
            <p className="wrap-text">For {user.email}</p>
            <form className="stack-form" onSubmit={submit}>
              <PasswordField
                label="New password"
                isNew
                value={password}
                onChange={setPassword}
              />
              {feedback}
              <Button disabled={busy}>
                {busy ? "One moment…" : "Save new password"}
              </Button>
            </form>
          </>
        ) : user ? (
          <>
            <h2>You’re in.</h2>
            <p className="wrap-text">{user.email}</p>
            {feedback}
            {google?.deleting &&
              (authLink === "google" || google.deleting !== user.id) && (
                <p role="alert" className="form-message is-error">
                  {authLink === "google"
                    ? "Google didn’t confirm it’s you, so nothing was deleted."
                    : "You chose a different Google account, so nothing was deleted."}
                </p>
              )}
            {accountError && (
              <div>
                <p role="status">{accountError}</p>
                <Button variant="outline" onClick={() => void retryAccount()}>
                  Try again
                </Button>
              </div>
            )}
            <Link className="button button-primary" href="/saved">
              See your saved places
            </Link>
            {admin && (
              <Link className="button button-outline" href="/admin">
                Manage the catalog
              </Link>
            )}
            <Button
              variant="ghost"
              onClick={async () => {
                const result = await supabase?.auth.signOut();
                if (result?.error) setNotice(result.error.message);
              }}
            >
              Sign out
            </Button>
            {admin ? (
              <small>
                To delete an administrator account, ask another administrator to
                remove its access first.
              </small>
            ) : (
              !accountError &&
              user.email && (
                <DeleteAccount
                  key={user.id}
                  id={user.id}
                  email={user.email}
                  withGoogle={!hasPassword(user)}
                  confirmed={!authLink && google?.deleting === user.id}
                />
              )
            )}
          </>
        ) : (
          <>
            <h2>{copy[mode].title}</h2>
            <p>{copy[mode].intro}</p>
            {authLink && !message.text && (
              <p role="status" className="form-message is-error">
                {authLink === "google"
                  ? "Google sign-in didn’t finish. Try again, or use your email."
                  : "That email link is invalid or has expired. Sign in, or request a new password link."}
              </p>
            )}
            {!supabase && (
              <p className="demo-banner">
                Connect Supabase in .env.local to enable accounts.
              </p>
            )}
            {mode !== "forgot" && (
              <>
                <GoogleButton
                  visit={{ terms: termsVersion }}
                  onStart={() => {
                    setMessage({ text: "", error: false });
                    if (next) rememberPath(next);
                  }}
                  onError={(text) => setMessage({ text, error: true })}
                >
                  Continue with Google
                </GoogleButton>
                <small className="google-terms">
                  By continuing with Google, you accept the{" "}
                  <Link className="text-link" href="/terms" target="_blank">
                    terms of use
                  </Link>{" "}
                  and the use of your data described on the{" "}
                  <Link className="text-link" href="/privacy" target="_blank">
                    privacy page
                  </Link>
                  .
                </small>
                <p className="or-divider">or use your email</p>
              </>
            )}
            <form className="stack-form" onSubmit={submit}>
              <label>
                Email
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {mode !== "forgot" && (
                <PasswordField
                  key={mode}
                  label="Password"
                  isNew={mode === "signup"}
                  value={password}
                  onChange={setPassword}
                />
              )}
              {mode === "signin" && (
                <button
                  type="button"
                  className="text-button forgot-link"
                  onClick={() => switchMode("forgot")}
                >
                  Forgot your password?
                </button>
              )}
              {mode === "signup" && (
                <>
                  <label className="checkbox-label">
                    <input type="checkbox" required />
                    <span>
                      I accept the{" "}
                      <Link className="text-link" href="/terms" target="_blank">
                        terms of use
                      </Link>{" "}
                      and the use of my data described on the{" "}
                      <Link className="text-link" href="/privacy" target="_blank">
                        privacy page
                      </Link>
                      .
                    </span>
                  </label>
                  <small>
                    We use your email to run your account. Under law 09-08 you
                    can see, correct or delete your data, or object to its use.
                    {legal.cndpReceipt && ` CNDP receipt: ${legal.cndpReceipt}.`}
                  </small>
                </>
              )}
              {feedback}
              <Button disabled={busy || !supabase}>
                {busy ? "One moment…" : copy[mode].action}
              </Button>
            </form>
            <p className="account-switch">
              {mode === "signin"
                ? "New here?"
                : mode === "signup" && "Already have an account?"}
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  switchMode(mode === "signin" ? "signup" : "signin")
                }
              >
                {mode === "signin"
                  ? "Create an account"
                  : mode === "signup"
                    ? "Sign in"
                    : "Back to sign in"}
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
