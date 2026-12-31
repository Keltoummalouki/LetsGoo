"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { send } from "@/lib/api";
import { moneyText, peopleText, whenText, type OwnBooking } from "@/lib/booking";
import { explain } from "@/lib/business";
import { ConfirmButton, useAction } from "./admin/parts";
import { LoadProblem } from "./loading-skeleton";
import { useLoad } from "./use-load";
import "./booking.css";

export function OwnBookings() {
  const { data, failed, reload } = useLoad<{ coming: OwnBooking[]; past: OwnBooking[] }>("/me/bookings");
  const section = useRef<HTMLElement>(null);
  const ready = !!data;
  // Emails link here, before the bookings have loaded.
  useEffect(() => {
    if (ready && window.location.hash === "#bookings") section.current?.scrollIntoView();
  }, [ready]);
  if (failed && !data)
    return (
      <section id="bookings">
        <h2>Your bookings</h2>
        <LoadProblem what="your bookings" onRetry={() => void reload()} />
      </section>
    );
  if (!data || !(data.coming.length + data.past.length)) return null;
  return (
    <section id="bookings" ref={section} aria-labelledby="own-bookings">
      <h2 id="own-bookings">Your bookings</h2>
      {data.coming.length ? (
        <List bookings={data.coming} onChange={reload} />
      ) : (
        <p className="account-lead">Nothing coming up.</p>
      )}
      {data.past.length > 0 && (
        <details className="past-bookings">
          <summary>Past bookings</summary>
          <List bookings={data.past} onChange={reload} />
        </details>
      )}
    </section>
  );
}
function List({ bookings, onChange }: { bookings: OwnBooking[]; onChange: () => Promise<void> }) {
  const act = useAction(explain);
  return (
    <ul className="own-bookings">
      {bookings.map((booking) => {
        const { place, when } = booking;
        const cancelled = booking.status === "cancelled";
        return (
          <li key={booking.id}>
            <h3>{place.slug ? <Link href={`/places/${place.slug}`}>{place.name}</Link> : place.name}</h3>
            <span className={`own-status ${cancelled ? "tone-rose" : "tone-green"}`}>
              {cancelled ? "Cancelled" : "Confirmed"}
            </span>
            <p>
              <strong>{whenText(when)}</strong>
            </p>
            <p>
              {booking.offer_name} · {peopleText(booking.people)} · {moneyText(booking.price)}
              {!cancelled && booking.price > 0 && " at the venue"}
            </p>
            {cancelled ? (
              booking.cancelled_by === "business" && (
                <p>The venue cancelled: {booking.cancel_reason}</p>
              )
            ) : (
              <>
                <p>
                  Code: <strong className="booking-code">{booking.code}</strong>
                </p>
                {(place.address || place.phone) && (
                  <p>
                    {place.address}
                    {place.address && place.phone && " · "}
                    {place.phone && <a href={`tel:${place.phone}`}>{place.phone}</a>}
                  </p>
                )}
              </>
            )}
            {booking.canCancel && (
              <ConfirmButton
                icon={<X size={16} aria-hidden="true" />}
                label="Cancel"
                name={`your booking at ${place.name}, ${whenText(when)}`}
                question={`Cancel your booking at ${place.name}?`}
                detail={`${whenText(when)}. Someone else can then take this time.`}
                confirm="Cancel my booking"
                keep="Keep it"
                danger
                onConfirm={async () => {
                  await act(send("POST", `/bookings/${booking.id}/cancel`), "Booking cancelled.");
                  await onChange();
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
