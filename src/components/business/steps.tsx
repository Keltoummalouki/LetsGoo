import { Check } from "lucide-react";

const steps = [
  "Create your account",
  "Complete your profile",
  "Our team confirms it",
  "You appear in search",
];
// How far a new business has come.
export function BusinessSteps({ current }: { current: number }) {
  return (
    <ol className="business-steps" aria-label="Your progress">
      {steps.map((step, i) => (
        <li
          key={step}
          className={i < current ? "is-done" : undefined}
          aria-current={i === current ? "step" : undefined}
        >
          <span aria-hidden="true">
            {i < current ? <Check size={16} strokeWidth={3} /> : i + 1}
          </span>
          {step}
          {i < current && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
