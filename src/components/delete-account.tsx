"use client";
import { useEffect, useEffectEvent, useRef } from "react";
import { Trash2 } from "lucide-react";
import { continueWithGoogle, deleteOwnAccount, tooLate } from "@/lib/sign-in";
import { useCatalog } from "./catalog-provider";
import { Button } from "./ui/button";
import { useConfirm } from "./use-confirm";

export function DeleteAccount({
  id,
  email,
  withGoogle,
  confirmed,
  business,
}: {
  id: string;
  email: string;
  // The account has no password, so Google confirms who is asking.
  withGoogle: boolean;
  // Google just did, and the page has reloaded.
  confirmed: boolean;
  // They manage places on the site.
  business: boolean;
}) {
  const lasting = `This permanently deletes your account, saved places and reviews, and cancels your bookings and unpaid passes${business ? ", with your business details. The places you manage stay listed, but you can’t edit them any more" : ""}. It can’t be undone.`;
  const { setNotice, signedOut } = useCatalog();
  const ask = useConfirm();
  const resumed = useRef(false);

  // Resolves to what went wrong, if anything.
  async function remove(password: string) {
    // The server only accepts the password, or a sign-in from the last few minutes.
    const problem = await deleteOwnAccount(withGoogle ? undefined : password);
    if (problem) return problem;
    setNotice("Your account, saved places and reviews have been deleted.");
    signedOut();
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
        expired = withGoogle && problem === tooLate;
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
