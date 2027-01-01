"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { send } from "@/lib/api";
import { dayText, durationText, moneyText, peopleText, type BookableOffer } from "@/lib/booking";
import { explain } from "@/lib/business";
import type { Place } from "@/lib/data";
import { offline } from "@/lib/sign-in";
import { ticketPath } from "@/lib/ticket";
import { useCatalog } from "./catalog-provider";
import { PhoneField } from "./phone-field";
import { SignInLink } from "./sign-in-link";
import { ratesText, TimePicker, useTimePicker } from "./time-picker";
import { Button } from "./ui/button";

type Done = { code: string; summary: string; total: number };
export function PlaceBooking({ place, offers }: { place: Place; offers: BookableOffer[] }) {
  const [offerId, setOfferId] = useState(offers[0].id);
  const [done, setDone] = useState<Done | null>(null);
  const offer = offers.find((o) => o.id === offerId) ?? offers[0];
  return (
    <section id="book" className="place-booking">
      <h2>Book a time</h2>
      {done ? (
        <Booked place={place} done={done} onAgain={() => setDone(null)} />
      ) : (
        <>
          <p>It’s confirmed straight away. You pay at the venue.</p>
          {offers.length > 1 && (
            <fieldset className="choices is-list">
              <legend>What would you like to book?</legend>
              {offers.map((o) => (
                <label key={o.id} className="choice">
                  <input
                    type="radio"
                    name="offer"
                    checked={o.id === offer.id}
                    onChange={() => setOfferId(o.id)}
                  />
                  <span>
                    <strong>{o.name}</strong>
                    <small>{ratesText(o)}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <BookingForm key={offer.id} offer={offer} named={offers.length === 1} onDone={setDone} />
        </>
      )}
    </section>
  );
}

function BookingForm({
  offer,
  named,
  onDone,
}: {
  offer: BookableOffer;
  // Show what is on offer here, because there was nothing to choose from.
  named: boolean;
  onDone: (done: Done) => void;
}) {
  const { user } = useCatalog();
  const picker = useTimePicker(offer, "/booking-offers");
  const [guest, setGuest] = useState({ name: user?.name ?? "", phone: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { chosen, minutes, people, total } = picker;
  const field = (key: keyof typeof guest) => ({
    value: guest[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setGuest({ ...guest, [key]: e.target.value }),
  });
  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen) return setProblem("Choose a time first.");
    setBusy(true);
    setProblem("");
    try {
      const { data, error } = await send<{ code: string }>("POST", "/bookings", {
        offer_id: offer.id,
        minutes,
        people,
        start: chosen.start,
        ...guest,
      });
      if (!error)
        return onDone({
          code: data.code,
          total,
          summary: `${offer.name}, ${dayText(chosen.date)} at ${chosen.time}, ${durationText(minutes)}, for ${peopleText(people)}`,
        });
      setProblem(explain(error));
      // Someone else may have been faster, so show what is left now.
      await picker.times.reload();
    } catch {
      setProblem(offline);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack-form" onSubmit={book}>
      {named && (
        <div>
          <h3>{offer.name}</h3>
          <p className="muted">{ratesText(offer)}</p>
        </div>
      )}
      {offer.description && <p className="offer-text">{offer.description}</p>}
      <TimePicker picker={picker} />
      {user ? (
        <>
          <div className="form-grid guest-fields">
            <label>
              Your name
              <input required maxLength={80} autoComplete="name" {...field("name")} />
            </label>
            <PhoneField
              label="Your phone number"
              required
              autoComplete="tel"
              value={guest.phone}
              onChange={(phone) => setGuest({ ...guest, phone })}
            />
          </div>
          <label>
            Note for the venue (optional)
            <textarea rows={2} maxLength={500} {...field("note")} />
          </label>
          <small>The venue sees your name, phone number and note.</small>
        </>
      ) : null}
      {problem && (
        <p className="form-message is-error" role="alert">
          {problem}
        </p>
      )}
      <div className="booking-end">
        <p aria-live="polite">
          {chosen ? (
            <>
              {dayText(chosen.date)} at {chosen.time} · <strong>{moneyText(total)}</strong>
            </>
          ) : (
            "Choose a time to see the total."
          )}
        </p>
        {user ? (
          <Button disabled={busy || !chosen}>
            <CalendarCheck size={18} aria-hidden="true" />{" "}
            {busy ? "Booking…" : "Confirm my booking"}
          </Button>
        ) : (
          <SignInLink section="book" className="button button-primary">
            Sign in to book
          </SignInLink>
        )}
      </div>
    </form>
  );
}

function Booked({ place, done, onAgain }: { place: Place; done: Done; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The form this answers is gone, so continue from here.
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="booked">
      <h3 ref={heading} tabIndex={-1}>
        You’re booked at {place.name}.
      </h3>
      <p>{done.summary}.</p>
      <p>
        Your code: <strong className="booking-code">{done.code}</strong>
      </p>
      <p>
        {done.total
          ? `Show your ticket when you arrive, and pay ${moneyText(done.total)} there.`
          : "Show your ticket when you arrive. It’s free."}{" "}
        We’ve sent it to your email too.
      </p>
      <div className="actions">
        <Link className="button button-primary" href={ticketPath(done.code)}>
          Show my ticket
        </Link>
        <Button variant="outline" onClick={onAgain}>
          Book another time
        </Button>
      </div>
    </div>
  );
}
