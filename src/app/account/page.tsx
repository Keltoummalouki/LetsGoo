"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MailCheck, Store, User } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountIntro } from "@/components/account-intro";
import { useCatalog } from "@/components/catalog-provider";
import { AccountHome } from "@/components/account-home";
import { GoogleButton } from "@/components/google-button";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { PasswordField } from "@/components/password-field";
import { PhoneField } from "@/components/phone-field";
import { Button } from "@/components/ui/button";
import { forgetGoogle, readGoogle } from "@/lib/google-return";
import { legal, termsVersion } from "@/lib/legal";
import {
  destination,
  forBusiness,
  forgetPath,
  rememberPath,
  safePath,
  takeRememberedPath,
} from "@/lib/return-path";
import { landing, roleOf } from "@/lib/roles";
import { acceptTerms, requestReset, resetPassword, signIn, signUp } from "@/lib/sign-in";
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
const businessIntro = {
  signin: "Sign in to manage your place.",
  signup: "Create your account, then complete your business profile.",
  forgot: copy.forgot.intro,
};
const audiences = [
  { label: "Visitor", business: false, Icon: User },
  { label: "Business owner", business: true, Icon: Store },
];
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
  const params = useSearchParams();
  const from = safePath(params.get("next"));
  const { user, authLink, authLoading, accountError, retryAccount, accountChanged } = useCatalog();
  const [mode, setMode] = useState<keyof typeof copy>(params.has("forgot") ? "forgot" : "signin"),
    [name, setName] = useState(""),
    [businessName, setBusinessName] = useState(""),
    [phone, setPhone] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [repeated, setRepeated] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState({ text: "", error: false }),
    // An email is on its way, so the page says what to do next.
    [sent, setSent] = useState(false),
    [chosen, setChosen] = useState<boolean | null>(null);
  // Why this tab went to Google, if it just came back.
  const [google] = useState(() => (typeof window === "undefined" ? null : readGoogle()));
  const choosingPassword = authLink === "recovery";
  // The same account serves both. This only changes the words and where people go next.
  const business = chosen ?? (forBusiness(from) || (!authLoading && !!google?.business));
  const next = destination(from, business);
  // Google can open an account in one step, so note the terms shown beside its button.
  useEffect(() => {
    if (!google || authLoading) return;
    forgetGoogle();
    if (user && !authLink && google.terms && user.terms_version !== google.terms)
      void acceptTerms(google.terms);
  }, [google, user, authLoading, authLink]);
  // They have just signed in, rather than opened their account.
  const arriving = useRef(!!google && !google.deleting);
  // Someone who came here to save or review something goes back to it once signed in.
  // Administrators and businesses go to their dashboard instead.
  useEffect(() => {
    if (!user || authLoading || authLink) return;
    const remembered = takeRememberedPath();
    const wanted = next || remembered;
    if (!wanted && !arriving.current) return;
    const target = landing(roleOf(user), wanted);
    if (target) router.replace(target);
  }, [user, authLoading, authLink, next, router]);
  // When another form takes the place of this one, start from its title.
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) title.current?.focus();
    moved.current = false;
  }, [mode, sent]);
  function switchMode(next: keyof typeof copy) {
    moved.current = true;
    setMode(next);
    setSent(false);
    setRepeated("");
    setMessage({ text: "", error: false });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage({ text: "", error: false });
    forgetGoogle();
    const task = choosingPassword ? "reset" : mode;
    const problem = await {
      reset: () => resetPassword(password),
      signin: () => signIn(email, password, next),
      signup: () =>
        signUp(
          {
            email,
            password,
            ...(business ? { name: "", businessName, phone } : { name: name.trim() }),
          },
          next,
        ),
      forgot: () => requestReset(email),
    }[task]();
    if (!problem) {
      if (task === "signup" && next) rememberPath(next);
      if (task === "reset") setMode("signin");
      if (task === "signin") arriving.current = true;
      if (task === "reset" || task === "signin") await accountChanged();
      setPassword("");
      setRepeated("");
      if (task === "signup" || task === "forgot") {
        moved.current = true;
        setSent(true);
      }
    }
    setMessage({
      error: !!problem,
      text:
        problem ||
        {
          reset: "Your new password is saved. Sign in with it to continue.",
          // What the page shows next says these.
          signin: "",
          signup: "",
          forgot: "",
        }[task],
    });
    setBusy(false);
  }
  const feedback = message.text && (
    <p
      role={message.error ? "alert" : "status"}
      className={message.error ? "form-message is-error" : "form-message"}
    >
      {message.text}
    </p>
  );
  if (user && !choosingPassword)
    return (
      <AccountHome user={user} deleting={!authLink && google?.deleting === user.id}>
        {feedback}
        {google?.deleting && (authLink === "google" || google.deleting !== user.id) && (
          <p role="alert" className="form-message is-error">
            {authLink === "google"
              ? "Google didn’t confirm it’s you, so nothing was deleted."
              : "You chose a different Google account, so nothing was deleted."}
          </p>
        )}
      </AccountHome>
    );
  return (
    <main id="main" className="page account-page">
      <AccountIntro business={business} />
      <section className="account-panel">
        {authLoading ? (
          <LoadingSkeleton label="Loading your account" />
        ) : choosingPassword ? (
          <>
            <h1>Choose a new password.</h1>
            <form className="stack-form" onSubmit={submit}>
              <PasswordField label="New password" isNew value={password} onChange={setPassword} />
              {feedback}
              <Button disabled={busy}>{busy ? "One moment…" : "Save new password"}</Button>
            </form>
          </>
        ) : sent ? (
          <div className="account-sent">
            <span className="account-sent-icon">
              <MailCheck size={30} aria-hidden="true" />
            </span>
            <h1 ref={title} tabIndex={-1}>
              Check your inbox.
            </h1>
            {/* Neither text reveals whether the email already has an account. */}
            {mode === "signup" ? (
              <p>
                Open the link we sent you at <strong>{email}</strong> to finish creating your
                account.
              </p>
            ) : (
              <p>
                If <strong>{email}</strong> has an account, a link to choose a new password is on
                its way.
              </p>
            )}
            <p className="muted">
              Nothing there? Check your spam folder, or{" "}
              <button type="button" className="inline-button" onClick={() => switchMode(mode)}>
                use another email
              </button>
              .
            </p>
            <Button variant="outline" onClick={() => switchMode("signin")}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <>
            {mode !== "forgot" && (
              <fieldset className="account-audience">
                <legend className="sr-only">Who are you?</legend>
                {audiences.map(({ label, Icon, ...audience }) => (
                  <label key={label}>
                    <input
                      type="radio"
                      name="audience"
                      checked={audience.business === business}
                      onChange={() => {
                        setChosen(audience.business);
                        setMessage({ text: "", error: false });
                        // An earlier visit must not decide where this one goes.
                        forgetPath();
                      }}
                    />
                    <span>
                      <Icon size={18} aria-hidden="true" /> {label}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            <header className="account-title">
              <h1 ref={title} tabIndex={-1}>
                {copy[mode].title}
              </h1>
              <p>{business ? businessIntro[mode] : copy[mode].intro}</p>
            </header>
            {authLink && !message.text && (
              <p role="status" className="form-message is-error">
                {authLink === "google"
                  ? "Google sign-in didn’t finish. Try again, or use your email."
                  : authLink === "unconfirmed"
                    ? "This email already has an account that isn’t confirmed. Choose “Forgot your password?” to confirm it. Google will then work too."
                    : "That email link is invalid or has expired. Sign in, or request a new password link."}
              </p>
            )}
            {accountError && (
              <div className="form-message is-error account-problem">
                <p role="alert">{accountError}</p>
                <Button variant="outline" onClick={() => void retryAccount()}>
                  Try again
                </Button>
              </div>
            )}
            {mode !== "forgot" && (
              <>
                <div className="google-choice">
                  <GoogleButton
                    visit={{ terms: termsVersion, business }}
                    onStart={() => {
                      setMessage({ text: "", error: false });
                      if (next) rememberPath(next);
                    }}
                    onError={(text) => setMessage({ text, error: true })}
                  >
                    Continue with Google
                  </GoogleButton>
                  <small>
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
                </div>
                <p className="or-divider">or use your email</p>
              </>
            )}
            <form className="stack-form" onSubmit={submit}>
              {mode === "signup" &&
                (business ? (
                  <label>
                    Business name
                    <input
                      autoComplete="organization"
                      required
                      maxLength={120}
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                    />
                  </label>
                ) : (
                  <label>
                    Your name
                    <input
                      autoComplete="name"
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                ))}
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
              {mode === "signup" && business && (
                <PhoneField
                  label="Phone number"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={setPhone}
                />
              )}
              {mode !== "forgot" && (
                <div className="password-row">
                  <PasswordField
                    key={mode}
                    label="Password"
                    isNew={mode === "signup"}
                    value={password}
                    onChange={setPassword}
                  />
                  {/* Shown beside the label, but reached after the password. */}
                  {mode === "signin" && (
                    <button
                      type="button"
                      className="forgot-link"
                      onClick={() => switchMode("forgot")}
                    >
                      Forgot your password?
                    </button>
                  )}
                </div>
              )}
              {mode === "signup" && (
                <>
                  <PasswordField
                    label="Confirm password"
                    repeats={password}
                    value={repeated}
                    onChange={setRepeated}
                  />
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
                </>
              )}
              {feedback}
              <Button disabled={busy}>{busy ? "One moment…" : copy[mode].action}</Button>
              {mode === "signup" && (
                <small className="account-law">
                  We use your{" "}
                  {business
                    ? "email to run your account, and your business name and phone number to reach you about your place"
                    : "name and email to run your account"}
                  . Under <span className="whitespace-nowrap">law 09-08</span> you can see, correct
                  or delete your data, or object to its use.
                  {legal.cndpReceipt && ` CNDP receipt: ${legal.cndpReceipt}.`}
                </small>
              )}
            </form>
            <p className="account-switch">
              {mode === "signin"
                ? "New here?"
                : mode === "signup" &&
                  (business ? "Already use LetsGoo?" : "Already have an account?")}
              <button
                type="button"
                className="text-button"
                onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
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
