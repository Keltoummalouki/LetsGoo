"use client";
import { useEffect, useRef } from "react";
import { useCatalog } from "./catalog-provider";
import "./confirm.css";

type Question = {
  title: string;
  detail?: string;
  confirm: string;
  cancel?: string;
  // Something is lost for good, so Enter alone must not do it.
  danger?: boolean;
  password?: boolean;
  // Asks for a few words too, under this label.
  answer?: string;
  // Runs while the dialog waits. Text it returns is shown there as a problem.
  run: (typed: string) => Promise<string | void>;
};

// Asks once, in a SweetAlert dialog, before doing something that affects people or data.
export function useConfirm() {
  const { setNotice } = useCatalog();
  const mounted = useRef(false);
  const dismiss = useRef<(() => void) | null>(null);
  // Leaving the page takes an unanswered question with it.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      dismiss.current?.();
    };
  }, []);
  return async ({
    title,
    detail,
    confirm,
    cancel,
    danger,
    password,
    answer,
    run,
  }: Question) => {
    try {
      const { default: Swal } = await import("sweetalert2");
      if (!mounted.current) return;
      const idle = () => !Swal.isLoading();
      dismiss.current = () => {
        if (idle()) Swal.close();
      };
      await Swal.fire({
        // Names come from people, so never pass them as HTML.
        titleText: title,
        text: detail,
        icon: danger ? "warning" : "question",
        confirmButtonText: confirm,
        cancelButtonText: cancel ?? "Cancel",
        showCancelButton: true,
        reverseButtons: true,
        focusCancel: danger && !password && !answer,
        buttonsStyling: false,
        customClass: {
          container: "ask",
          confirmButton: `button button-primary${danger ? " tone-rose ask-danger" : ""}`,
          cancelButton: "button button-outline",
        },
        ...(password && {
          input: "password" as const,
          inputLabel: "Your password",
          inputAttributes: {
            autocomplete: "current-password",
            autocapitalize: "none",
          },
        }),
        ...(answer && {
          input: "textarea" as const,
          inputLabel: answer,
          inputAttributes: { maxlength: "500" },
        }),
        showLoaderOnConfirm: true,
        allowOutsideClick: idle,
        allowEscapeKey: idle,
        preConfirm: async (value: unknown) => {
          const typed = typeof value === "string" ? value : "";
          const problem =
            password && !typed ? "Enter your password." : await run(typed);
          if (problem) Swal.showValidationMessage(problem);
        },
      });
    } catch {
      setNotice("Something went wrong. Check your connection and try again.");
    } finally {
      dismiss.current = null;
    }
  };
}
