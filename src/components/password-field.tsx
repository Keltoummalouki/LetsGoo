"use client";
import { useId, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";

const shortest = 8;
const mismatch = "These passwords don’t match.";

export function PasswordField({
  label,
  value,
  onChange,
  isNew,
  repeats,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
  // The password this one has to repeat.
  repeats?: string;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  const repeating = repeats !== undefined;
  const differs = repeating && !!value && value !== repeats;
  // While someone is still typing the right thing, say nothing.
  const wrong = differs && !repeats.startsWith(value);
  const met = repeating ? !!value && !differs : value.length >= shortest;
  const hint = !repeating
    ? `Use at least ${shortest} characters.`
    : wrong
      ? mismatch
      : met && "The passwords match.";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input
          id={id}
          // The browser then refuses to send the form, and says why.
          ref={(input) => input?.setCustomValidity(differs ? mismatch : "")}
          type={shown ? "text" : "password"}
          autoComplete={isNew || repeating ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
          minLength={isNew ? shortest : undefined}
          aria-invalid={wrong || undefined}
          aria-describedby={isNew || repeating ? `${id}-hint` : undefined}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-controls={id}
          onClick={() => setShown(!shown)}
        >
          <Icon size={20} aria-hidden="true" />
        </button>
      </div>
      {(isNew || repeating) && (
        <small
          id={`${id}-hint`}
          className={wrong ? "is-wrong tone-rose" : met ? "is-met" : undefined}
          aria-live={repeating ? "polite" : undefined}
        >
          {met && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          {hint}
        </small>
      )}
    </div>
  );
}
