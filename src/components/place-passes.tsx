"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { send } from "@/lib/api";
import { moneyText } from "@/lib/booking";
import { explain } from "@/lib/business";
import type { Place } from "@/lib/data";
import { offline } from "@/lib/sign-in";
import { planText, ticketPath, type Plan } from "@/lib/ticket";
import { useCatalog } from "./catalog-provider";
import { PhoneField } from "./phone-field";
import { SignInLink } from "./sign-in-link";
import { Button } from "./ui/button";
import "./booking.css";

export function PlacePasses({ place, plans }: { place: Place; plans: Plan[] }) {
  const { user } = useCatalog();
  const [chosen, setChosen] = useState("");
  const [taken, setTaken] = useState<{ plan: Plan; code: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The form this answers is gone, so continue from here.
  useEffect(() => heading.current?.focus(), [taken]);
  return (
    <section id="passes">
      <h2>Passes</h2>
      <p>
        For people who come often, or for the whole day. You pay at the venue, and it starts then.
      </p>
      {taken && (
        <div className="booked">
          <h3 ref={heading} tabIndex={-1}>
            Your pass for {place.name} is waiting.
          </h3>
          <p>
            Show it when you arrive
            {taken.plan.price ? ` and pay ${moneyText(taken.plan.price)}` : ""}. The venue then
            starts it. We’ve sent it to your email too.
          </p>
          <div className="actions">
            <Link className="button button-primary" href={ticketPath(taken.code)}>
              Show my pass
            </Link>
          </div>
        </div>
      )}
      <ul className="plan-list">
        {plans.map((plan) => (
          <li key={plan.id}>
            <CreditCard size={22} aria-hidden="true" />
            <div>
              <h3>{plan.name}</h3>
              <p>{planText(plan)}</p>
              {plan.description && <p className="offer-text">{plan.description}</p>}
            </div>
            <strong>{moneyText(plan.price)}</strong>
            {chosen === plan.id && user ? (
              <TakePass
                plan={plan}
                name={user.name}
                onClose={() => setChosen("")}
                onTaken={(code) => {
                  setChosen("");
                  setTaken({ plan, code });
                }}
              />
            ) : user ? (
              <Button
                variant="outline"
                aria-label={`Get the pass ${plan.name}`}
                onClick={() => setChosen(plan.id)}
              >
                Get this pass
              </Button>
            ) : (
              <SignInLink
                section="passes"
                className="button button-outline"
                aria-label={`Sign in to get the pass ${plan.name}`}
              >
                Sign in to get it
              </SignInLink>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
function TakePass({
  plan,
  name,
  onClose,
  onTaken,
}: {
  plan: Plan;
  name: string;
  onClose: () => void;
  onTaken: (code: string) => void;
}) {
  const [guest, setGuest] = useState({ name, phone: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const field = (key: keyof typeof guest) => ({
    value: guest[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setGuest({ ...guest, [key]: e.target.value }),
  });
  return (
    <form
      className="stack-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem("");
        try {
          const { data, error } = await send<{ code: string }>("POST", "/passes", {
            plan_id: plan.id,
            ...guest,
          });
          if (!error) return onTaken(data.code);
          setProblem(explain(error));
        } catch {
          setProblem(offline);
        }
        setBusy(false);
      }}
    >
      <div className="form-grid guest-fields">
        <label>
          Your name
          <input required autoFocus maxLength={80} autoComplete="name" {...field("name")} />
        </label>
        <PhoneField
          label="Your phone number"
          required
          autoComplete="tel"
          value={guest.phone}
          onChange={(phone) => setGuest({ ...guest, phone })}
        />
      </div>
      <small>The venue sees your name and phone number.</small>
      {problem && (
        <p className="form-message is-error" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : "Take this pass"}</Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Not now
        </Button>
      </div>
    </form>
  );
}
