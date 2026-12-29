"use client";
import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { errorText } from "@/lib/admin";
import { useCatalog } from "@/components/catalog-provider";
import { Button } from "@/components/ui/button";

type Result = PromiseLike<{
  error: { code?: string; message: string } | null;
}>;
// Runs a database change and reports the outcome in the notice bar.
export function useAction() {
  const { setNotice } = useCatalog();
  return async (request: Result, success: string) => {
    try {
      const { error } = await request;
      setNotice(error ? errorText(error) : success);
      return !error;
    } catch {
      setNotice(
        "Couldn’t reach the database. Check your connection and try again.",
      );
      return false;
    }
  };
}

export function Status({
  tone,
  children,
}: {
  tone: "on" | "off" | "warn";
  children: ReactNode;
}) {
  return <span className={`desk-status is-${tone}`}>{children}</span>;
}

// Asks once, in place, before doing something that affects visitors or data.
export function ConfirmButton({
  icon,
  label,
  name,
  question,
  confirm,
  onConfirm,
}: {
  icon: ReactNode;
  label: string;
  name: string;
  question: string;
  confirm: string;
  onConfirm: () => Promise<unknown>;
}) {
  const [step, setStep] = useState<"idle" | "asking" | "busy" | "back">("idle");
  if (step === "idle" || step === "back")
    return (
      <Button
        type="button"
        variant="ghost"
        aria-label={`${label} ${name}`}
        autoFocus={step === "back"}
        onClick={() => setStep("asking")}
      >
        {icon} {label}
      </Button>
    );
  return (
    <div className="desk-confirm" role="group" aria-label={question}>
      <p>{question}</p>
      <Button
        type="button"
        autoFocus
        disabled={step === "busy"}
        onClick={async () => {
          setStep("busy");
          await onConfirm();
          setStep("back");
        }}
      >
        {step === "busy" ? "One moment…" : confirm}
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={step === "busy"}
        onClick={() => setStep("back")}
      >
        Cancel
      </Button>
    </div>
  );
}

export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="desk-search">
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

// A name with its place count that can be renamed or deleted in place.
export function NameRow({
  name,
  note,
  used,
  heading,
  onRename,
  onDelete,
  icons,
}: {
  name: string;
  note: string;
  used: boolean;
  heading?: boolean;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => Promise<unknown>;
  icons: { edit: ReactNode; remove: ReactNode };
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (draft !== null)
    return (
      <form
        className="desk-rename"
        onSubmit={async (e) => {
          e.preventDefault();
          const next = draft.trim();
          if (!next || next === name) return setDraft(null);
          setBusy(true);
          const saved = await onRename(next);
          setBusy(false);
          if (saved) setDraft(null);
        }}
      >
        <input
          autoFocus
          required
          maxLength={80}
          aria-label={`New name for ${name}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </form>
    );
  return (
    <div className="desk-row is-short">
      <div className="desk-row-main">
        {heading ? <h2>{name}</h2> : <h3>{name}</h3>}
        <p>{note}</p>
      </div>
      <div className="desk-row-actions">
        <Button
          type="button"
          variant="ghost"
          aria-label={`Rename ${name}`}
          onClick={() => setDraft(name)}
        >
          {icons.edit} Rename
        </Button>
        {!used && (
          <ConfirmButton
            icon={icons.remove}
            label="Delete"
            name={name}
            question={`Delete ${name}?`}
            confirm="Delete"
            onConfirm={onDelete}
          />
        )}
      </div>
    </div>
  );
}

export function AddName({
  label,
  action,
  onAdd,
}: {
  label: string;
  action: string;
  onAdd: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="desk-rename"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        if (await onAdd(name.trim())) setName("");
        setBusy(false);
      }}
    >
      <input
        required
        maxLength={80}
        aria-label={label}
        placeholder={label}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button disabled={busy}>{busy ? "Adding…" : action}</Button>
    </form>
  );
}
