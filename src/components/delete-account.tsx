"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { isOutdated } from "@/lib/admin";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "./catalog-provider";
import { Button } from "./ui/button";

export function DeleteAccount({ email }: { email: string }) {
  const { setNotice } = useCatalog();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function close() {
    setOpen(false);
    setPassword("");
    setError("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    try {
      // The database only accepts a deletion just after a sign-in.
      const signIn = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signIn.error) {
        setError(
          signIn.error.code === "invalid_credentials"
            ? "That password isn’t right."
            : signIn.error.message,
        );
        return;
      }
      const { error } = await supabase.rpc("delete_own_account");
      if (error) {
        setError(
          isOutdated(error)
            ? "Account deletion isn’t available yet. Nothing was deleted."
            : error.message,
        );
        return;
      }
      setNotice("Your account, saved places and reviews have been deleted.");
      // The account is gone, so only this browser’s copy of the session is left.
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      setError(
        "Couldn’t reach the server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Trash2 size={16} aria-hidden="true" /> Delete my account
      </Button>
    );
  return (
    <form
      className="stack-form delete-account"
      onSubmit={submit}
      aria-labelledby="delete-account-title"
    >
      <h3 id="delete-account-title">Delete your account?</h3>
      <p>
        This permanently deletes your account, saved places and reviews. It
        can’t be undone.
      </p>
      <label>
        Your password
        <input
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy}>
        {busy ? "One moment…" : "Delete permanently"}
      </Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={close}>
        Keep my account
      </Button>
    </form>
  );
}
