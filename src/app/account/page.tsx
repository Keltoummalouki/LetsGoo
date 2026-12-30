"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { DeleteAccount } from "@/components/delete-account";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { Button } from "@/components/ui/button";
import { legal, termsVersion } from "@/lib/legal";
import { rememberPath, safePath, takeRememberedPath } from "@/lib/return-path";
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
    [message, setMessage] = useState("");
  const choosingPassword = !!user && authLink === "recovery";
  // Someone who came here to save or review something goes back to it once signed in.
  useEffect(() => {
    if (!user || authLoading || authLink) return;
    const remembered = takeRememberedPath();
    if (next || remembered) router.replace(next || remembered);
  }, [user, authLoading, authLink, next, router]);
  function switchMode(next: keyof typeof copy) {
    setMode(next);
    setMessage("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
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
      setMessage(
        choosingPassword
          ? "Your new password is saved. You’re signed in."
          : {
              signin: "You’re signed in. Your next outing is waiting.",
              signup:
                "Account created. Check your email if confirmation is required.",
              forgot:
                "If that email has an account, a reset link is on its way. Check your spam folder too.",
            }[mode],
      );
      if (choosingPassword) setMode("signin");
      setPassword("");
    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="main" className="page account-page">
      <div>
        <h1>
          A little more
          <br />
          to look forward to.
        </h1>
        <p className="page-intro">
          Save the places you love.
          <br />
          Share what’s worth knowing.
        </p>
      </div>
      <section className="account-panel">
        {authLoading ? (
          <p role="status">Loading your account…</p>
        ) : choosingPassword ? (
          <>
            <h2>Choose a new password.</h2>
            <p className="wrap-text">For {user.email}</p>
            <form className="stack-form" onSubmit={submit}>
              <label>
                New password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <small>Use at least 8 characters.</small>
              <Button disabled={busy}>
                {busy ? "One moment…" : "Save new password"}
              </Button>
            </form>
          </>
        ) : user ? (
          <>
            <h2>You’re in.</h2>
            <p className="wrap-text">{user.email}</p>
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
              user.email && <DeleteAccount key={user.id} email={user.email} />
            )}
          </>
        ) : (
          <>
            <h2>{copy[mode].title}</h2>
            <p>{copy[mode].intro}</p>
            {authLink && !message && (
              <p role="status" className="demo-banner">
                That email link is invalid or has expired. Sign in, or request a
                new password link.
              </p>
            )}
            {!supabase && (
              <p className="demo-banner">
                Connect Supabase in .env.local to enable accounts.
              </p>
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
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                    minLength={mode === "signup" ? 8 : undefined}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              )}
              {mode === "signup" && (
                <>
                  <small>Use at least 8 characters.</small>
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
              <Button disabled={busy || !supabase}>
                {busy ? "One moment…" : copy[mode].action}
              </Button>
            </form>
            {mode === "signin" && (
              <Button variant="ghost" onClick={() => switchMode("forgot")}>
                Forgot your password?
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin"
                ? "New here? Create an account"
                : mode === "signup"
                  ? "Already have an account? Sign in"
                  : "Back to sign in"}
            </Button>
          </>
        )}
        {message && (
          <p role="status" className="form-message">
            {message}
          </p>
        )}
      </section>
    </main>
  );
}
