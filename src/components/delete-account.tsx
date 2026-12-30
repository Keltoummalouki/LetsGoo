"use client";
import { useEffect, useEffectEvent, useRef } from "react";
import { Trash2 } from "lucide-react";
import { isOutdated } from "@/lib/admin";
import { continueWithGoogle, supabase } from "@/lib/supabase";
import { useCatalog } from "./catalog-provider";
import { Button } from "./ui/button";
import { useConfirm } from "./use-confirm";

const lasting =
  "This permanently deletes your account, saved places and reviews. It can’t be undone.";

export function DeleteAccount({
  id,
  email,
  withGoogle,
  confirmed,
}: {
  id: string;
  email: string;
  // The account has no password, so Google confirms who is asking.
  withGoogle: boolean;
  // Google just did, and the page has reloaded.
  confirmed: boolean;
}) {
  const { setNotice } = useCatalog();
  const ask = useConfirm();
  const resumed = useRef(false);

  // Resolves to what went wrong, if anything.
  async function remove(password: string) {
    if (!supabase) return "Accounts aren’t available right now.";
    try {
      // The database only accepts a deletion just after a sign-in.
      if (!withGoogle) {
        const signIn = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signIn.error)
          return signIn.error.code === "invalid_credentials"
            ? "That password isn’t right."
            : signIn.error.message;
      }
      const { error } = await supabase.rpc("delete_own_account");
      if (error)
        return isOutdated(error)
          ? "Account deletion isn’t available yet. Nothing was deleted."
          : error.message;
      setNotice("Your account, saved places and reviews have been deleted.");
      // The account is gone, so only this browser’s copy of the session is left.
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      return "Couldn’t reach the server. Check your connection and try again.";
    }
  }
  const askGoogle = (detail = lasting) =>
    ask({
      title: "Delete your account?",
      detail,
      confirm: "Confirm with Google",
      cancel: "Keep my account",
      run: async () => {
        const problem = await continueWithGoogle({ deleting: id }, email);
        if (problem) return problem;
        // Google is opening. Going back from it can restore this page as it was left.
        await new Promise<void>((resolve) => {
          const restore = (e: PageTransitionEvent) => {
            if (!e.persisted) return;
            window.removeEventListener("pageshow", restore);
            resolve();
          };
          window.addEventListener("pageshow", restore);
        });
      },
    });
  async function askToDelete() {
    let expired = false;
    await ask({
      title: "Delete your account?",
      detail: lasting,
      confirm: "Delete permanently",
      cancel: "Keep my account",
      danger: true,
      password: !withGoogle,
      run: async (password) => {
        const problem = await remove(password);
        expired =
          withGoogle && !!problem?.startsWith("Enter your password again");
        if (!expired) return problem;
      },
    });
    if (expired)
      await askGoogle(
        "That took a little too long. Please confirm with Google again.",
      );
  }
  const resume = useEffectEvent(askToDelete);
  useEffect(() => {
    if (!confirmed || resumed.current) return;
    resumed.current = true;
    void resume();
  }, [confirmed]);
  return (
    <Button
      variant="ghost"
      onClick={() => void (withGoogle ? askGoogle() : askToDelete())}
    >
      <Trash2 size={16} aria-hidden="true" /> Delete my account
    </Button>
  );
}
