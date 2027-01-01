"use client";
import { useState } from "react";
import { Phone, Plus, ScanLine, X } from "lucide-react";
import { send } from "@/lib/api";
import { dayText, moneyText, peopleText, whenText, type PlaceBookingRow } from "@/lib/booking";
import { businessHref, explain, type OwnOffer, type OwnOffers } from "@/lib/business";
import type { Place } from "@/lib/data";
import { Status, useAction } from "@/components/admin/parts";
import { DatePicker } from "@/components/date-picker";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PhoneField } from "@/components/phone-field";
import { TimePicker, useTimePicker } from "@/components/time-picker";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/use-confirm";
import { useLoad } from "@/components/use-load";
import Link from "next/link";

const views = [
  { key: "coming", label: "Coming up", none: "No bookings coming up." },
  { key: "past", label: "Past", none: "No past bookings." },
  { key: "cancelled", label: "Cancelled", none: "No cancelled bookings." },
];
export function Bookings({ places, suspended }: { places: Place[]; suspended: boolean }) {
  const [view, setView] = useState(views[0]);
  const [placeId, setPlaceId] = useState("");
  const [date, setDate] = useState("");
  const [adding, setAdding] = useState(false);
  const query = new URLSearchParams({
    view: view.key,
    ...(placeId && { place: placeId }),
    ...(date && { date }),
  });
  const { data, loading, failed, reload } = useLoad<{ items: PlaceBookingRow[]; more: boolean }>(
    `/business/bookings?${query}`,
  );
  const byDay = Object.entries(Object.groupBy(data?.items ?? [], (booking) => booking.when.date));
  return (
    <>
      {!suspended &&
        (adding ? (
          <AddBooking
            places={places}
            onClose={() => setAdding(false)}
            onAdded={async () => {
              setAdding(false);
              await reload();
            }}
          />
        ) : (
          <Button className="add-booking" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden="true" /> Add a booking by phone or at the door
          </Button>
        ))}
      <section className="desk-panel" aria-label="Bookings">
        <div className="booking-tools">
          <div className="booking-views" role="group" aria-label="Show">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={v.key === view.key}
                onClick={() => setView(v)}
              >
                {v.label}
              </button>
            ))}
          </div>
          {places.length > 1 && (
            <Dropdown
              aria-label="Place"
              value={placeId}
              onChange={(e) => setPlaceId(e.target.value)}
            >
              <option value="">All my places</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </Dropdown>
          )}
          <DatePicker label="Day" value={date} onChange={setDate} />
        </div>
        {failed ? (
          <LoadProblem what="your bookings" onRetry={() => void reload()} />
        ) : !data ? (
          <LoadingSkeleton label="Loading your bookings" />
        ) : (
          <div aria-busy={loading}>
            {byDay.length === 0 && (
              <p className="desk-empty">{date ? `Nothing on ${dayText(date)}.` : view.none}</p>
            )}
            {byDay.map(([day, bookings]) => (
              <section key={day} className="booking-day">
                <h2>{dayText(day)}</h2>
                <div className="desk-rows">
                  {bookings!.map((booking) => (
                    <BookingRow
                      key={booking.id}
                      booking={booking}
                      withPlace={places.length > 1}
                      onChange={reload}
                    />
                  ))}
                </div>
              </section>
            ))}
            {data.more && (
              <p>Only the first 100 are shown. Choose a day to see all of its bookings.</p>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function BookingRow({
  booking,
  withPlace,
  onChange,
}: {
  booking: PlaceBookingRow;
  withPlace: boolean;
  onChange: () => Promise<void>;
}) {
  const ask = useConfirm();
  const act = useAction(explain);
  const name = booking.name || "Deleted account";
  return (
    <article className="desk-row">
      <div className="desk-row-main">
        <h3>
          {booking.when.from}–{booking.when.to} · {name}{" "}
          {booking.arrived && <Status tone="on">Came in at {booking.arrived}</Status>}
          {booking.status === "cancelled" && (
            <Status tone="off">
              {booking.cancelled_by === "guest" ? "Cancelled by the guest" : "Cancelled by you"}
            </Status>
          )}
        </h3>
        <p>
          {booking.offer_name} · {peopleText(booking.people)} · {moneyText(booking.price)}
          {withPlace && ` · ${booking.place_name}`}
        </p>
        <p>
          Code <strong className="booking-code">{booking.code}</strong>
        </p>
        {booking.note && <p className="desk-quote">{booking.note}</p>}
        {booking.cancel_reason && <p>Your reason: {booking.cancel_reason}</p>}
      </div>
      <div className="desk-row-actions">
        {booking.phone && (
          <a
            className="button button-ghost"
            href={`tel:${booking.phone}`}
            aria-label={`Call ${name}, ${booking.phone}`}
          >
            <Phone size={16} aria-hidden="true" /> {booking.phone}
          </a>
        )}
        {booking.canCancel && (
          <Link
            className="button button-ghost"
            aria-label={`Check in ${name}, ${whenText(booking.when)}`}
            href={businessHref({ section: "scan", code: booking.code })}
          >
            <ScanLine size={16} aria-hidden="true" /> Check in
          </Link>
        )}
        {booking.canCancel && (
          <Button
            type="button"
            variant="ghost"
            aria-haspopup="dialog"
            aria-label={`Cancel the booking of ${name}, ${whenText(booking.when)}`}
            onClick={() =>
              void ask({
                title: `Cancel the booking of ${name}?`,
                detail: `${whenText(booking.when)}. If they booked on LetsGoo, we email them your reason.`,
                confirm: "Cancel the booking",
                cancel: "Keep it",
                danger: true,
                answer: "Your reason",
                run: async (reason) => {
                  if (!reason.trim()) return "Tell them why.";
                  await act(
                    send("POST", `/business/bookings/${booking.id}/cancel`, { reason }),
                    "Booking cancelled.",
                  );
                  await onChange();
                },
              })
            }
          >
            <X size={16} aria-hidden="true" /> Cancel
          </Button>
        )}
      </div>
    </article>
  );
}

function AddBooking({
  places,
  onClose,
  onAdded,
}: {
  places: Place[];
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const { data, failed, reload } = useLoad<OwnOffers>("/business/offers");
  const [chosen, setChosen] = useState("");
  const offer = data?.offers.find((o) => o.id === chosen) ?? data?.offers[0];
  return (
    <section className="desk-panel" aria-labelledby="add-booking">
      <h2 id="add-booking">Add a booking</h2>
      <p>For people who call you or walk in, so nobody else can book their place.</p>
      {failed ? (
        <LoadProblem what="your offers" onRetry={() => void reload()} />
      ) : !data ? (
        <LoadingSkeleton label="Loading your offers" />
      ) : !offer ? (
        <p>
          <Link className="text-link" href={businessHref({ section: "offers", offer: "new" })}>
            Add an offer
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          {data.offers.length > 1 && (
            <label className="booking-offer">
              Offer
              <Dropdown value={offer.id} onChange={(e) => setChosen(e.target.value)}>
                {data.offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {places.length > 1 &&
                      ` · ${places.find((place) => place.id === o.place_id)?.name}`}
                  </option>
                ))}
              </Dropdown>
            </label>
          )}
          <AddBookingForm key={offer.id} offer={offer} onClose={onClose} onAdded={onAdded} />
        </>
      )}
    </section>
  );
}
function AddBookingForm({
  offer,
  onClose,
  onAdded,
}: {
  offer: OwnOffer;
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const picker = useTimePicker(offer, "/business/offers");
  const act = useAction(explain);
  const [guest, setGuest] = useState({ name: "", phone: "", note: "" });
  const [busy, setBusy] = useState(false);
  const { chosen, minutes, people, total } = picker;
  const field = (key: keyof typeof guest) => ({
    value: guest[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setGuest({ ...guest, [key]: e.target.value }),
  });
  return (
    <form
      className="admin-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!chosen) return;
        setBusy(true);
        const body = { offer_id: offer.id, minutes, people, start: chosen.start, ...guest };
        if (await act(send("POST", "/business/bookings", body), "Booking added.")) return onAdded();
        await picker.times.reload();
        setBusy(false);
      }}
    >
      <TimePicker picker={picker} />
      <div className="form-grid">
        <label>
          Their name
          <input required maxLength={80} {...field("name")} />
        </label>
        <PhoneField
          label="Their phone number (optional)"
          value={guest.phone}
          onChange={(phone) => setGuest({ ...guest, phone })}
        />
        <label>
          Note (optional)
          <input maxLength={500} {...field("note")} />
        </label>
      </div>
      <div className="actions">
        <Button disabled={busy || !chosen}>
          {busy
            ? "Adding…"
            : chosen
              ? `Add at ${chosen.time} · ${moneyText(total)}`
              : "Choose a time"}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </form>
  );
}
