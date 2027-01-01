"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { useCatalog } from "@/components/catalog-provider";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { signInAdmin } from "@/lib/sign-in";

export function AdminLogin({ next }: { next: string }) {
  const router = useRouter();
  const { accountChanged } = useCatalog();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    const wrong = await signInAdmin(email, password);
    if (wrong) {
      setProblem(wrong);
      setBusy(false);
      return;
    }
    await accountChanged();
    router.replace(next);
  }
  return (
    <main id="main" className="page admin-login">
      <section className="account-panel">
        <span className="admin-login-icon">
          <ShieldCheck size={26} aria-hidden="true" />
        </span>
        <header className="account-title">
          <h1>Administrator sign-in</h1>
          <p>Sign in to manage LetsGoo.</p>
        </header>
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
          <div className="password-row">
            <PasswordField label="Password" value={password} onChange={setPassword} />
            {/* Shown beside the label, but reached after the password. */}
            <Link className="forgot-link" href="/account?forgot">
              Forgot your password?
            </Link>
          </div>
          {problem && (
            <p role="alert" className="form-message is-error">
              {problem}
            </p>
          )}
          <Button disabled={busy}>{busy ? "One moment…" : "Sign in"}</Button>
        </form>
        <p className="muted">
          Only for our team. Visitors and businesses{" "}
          <Link className="text-link" href="/account">
            sign in here
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
