"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarOff, Pause, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { send } from "@/lib/api";
import {
  dayText,
  durationText,
  steps,
  type PricePer,
  type Rate,
  type Schedule,
} from "@/lib/booking";
import { businessHref, explain, type OwnOffer, type OwnOffers } from "@/lib/business";
import { changedValues, type Place } from "@/lib/data";
import { ConfirmButton, Status, useAction } from "@/components/admin/parts";
import { useCatalog } from "@/components/catalog-provider";
import { DatePicker } from "@/components/date-picker";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { ratesText } from "@/components/time-picker";
import { Button } from "@/components/ui/button";
import { useLoad } from "@/components/use-load";
import { WeeklyHours } from "@/components/weekly-hours";

const listHref = businessHref({ section: "offers" });
export function Offers({ places, editing }: { places: Place[]; editing: string | null }) {
  const { reload: reloadCatalog } = useCatalog();
  const { data, failed, reload } = useLoad<OwnOffers>("/business/offers");
  const act = useAction(explain);
  // Visitors see the same offers on the place page.
  const refresh = async () => void (await Promise.all([reload(), reloadCatalog()]));
  if (!data)
    return failed ? (
      <LoadProblem what="your offers" onRetry={() => void reload()} />
    ) : (
      <LoadingSkeleton label="Loading your offers" />
    );
  if (!places.length)
    return <p className="desk-panel">You can add offers once you manage a place.</p>;
  const offer = data.offers.find((o) => o.id === editing);
  if (offer || editing === "new")
    return <OfferForm key={editing} places={places} offer={offer} onSaved={refresh} />;
  return (
    <>
      <section className="desk-panel">
        <p>
          What visitors can book on LetsGoo. Bookings are confirmed while there is room, and people
          pay at your place.
        </p>
        <Link
          className="button button-primary add-offer"
          href={businessHref({ section: "offers", offer: "new" })}
        >
          <Plus size={18} aria-hidden="true" /> Add an offer
        </Link>
        {data.offers.length > 0 && (
          <div className="desk-rows">
            {data.offers.map((o) => (
              <article className="desk-row" key={o.id}>
                <div className="desk-row-main">
                  <h3>
                    {o.name}{" "}
                    <Status tone={o.active ? "on" : "off"}>
                      {o.active ? "Can be booked" : "Paused"}
                    </Status>
                  </h3>
                  <p>{ratesText(o)}</p>
                  <p>
                    {places.find((place) => place.id === o.place_id)?.name} ·{" "}
                    {o.price_per === "person" ? `${o.capacity} people` : `${o.capacity} groups`} at
                    the same time · {o.coming === 1 ? "1 booking" : `${o.coming} bookings`} coming
                    up
                  </p>
                </div>
                <div className="desk-row-actions">
                  <Link
                    className="button button-ghost"
                    aria-label={`Edit ${o.name}`}
                    href={businessHref({ section: "offers", offer: o.id })}
                  >
                    <Pencil size={16} aria-hidden="true" /> Edit
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`${o.active ? "Pause" : "Resume"} ${o.name}`}
                    onClick={async () => {
                      const done = o.active
                        ? "Paused. Bookings already made still count."
                        : "Visitors can book it again.";
                      if (
                        await act(
                          send("PATCH", `/business/offers/${o.id}`, { active: !o.active }),
                          done,
                        )
                      )
                        await refresh();
                    }}
                  >
                    {o.active ? (
                      <Pause size={16} aria-hidden="true" />
                    ) : (
                      <Play size={16} aria-hidden="true" />
                    )}{" "}
                    {o.active ? "Pause" : "Resume"}
                  </Button>
                  <ConfirmButton
                    icon={<Trash2 size={16} aria-hidden="true" />}
                    label="Delete"
                    name={o.name}
                    question={`Delete ${o.name}?`}
                    detail="It can’t be undone."
                    confirm="Delete"
                    danger
                    onConfirm={async () => {
                      if (await act(send("DELETE", `/business/offers/${o.id}`), "Offer deleted."))
                        await refresh();
                    }}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {data.offers.length > 0 && (
        <DaysOff places={places} closures={data.closures} onChange={reload} />
      )}
    </>
  );
}

function DaysOff({
  places,
  closures,
  onChange,
}: {
  places: Place[];
  closures: OwnOffers["closures"];
  onChange: () => Promise<void>;
}) {
  const { setNotice } = useCatalog();
  const act = useAction(explain);
  const [placeId, setPlaceId] = useState(places[0].id);
  const [day, setDay] = useState("");
  const [busy, setBusy] = useState(false);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!day) return setNotice("Choose a date first.");
    setBusy(true);
    const request = send<{ booked: number }>("PUT", `/business/places/${placeId}/closures/${day}`);
    if (await act(request, `Nobody can book on ${dayText(day)} anymore.`)) {
      const booked = (await request).data?.booked ?? 0;
      if (booked)
        setNotice(
          `Closed on ${dayText(day)}. ${booked === 1 ? "1 booking was" : `${booked} bookings were`} already made for that day: cancel ${booked === 1 ? "it" : "them"} in Bookings if you can’t welcome them.`,
        );
      setDay("");
      await onChange();
    }
    setBusy(false);
  }
  return (
    <section className="desk-panel" aria-labelledby="days-off">
      <h2 id="days-off">Days off</h2>
      <p>Close for a holiday or an event. Your weekly hours stay the same.</p>
      <form className="days-off" onSubmit={add}>
        {places.length > 1 && (
          <label>
            Place
            <Dropdown value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </Dropdown>
          </label>
        )}
        <DatePicker label="Closed on" value={day} onChange={setDay} />
        <Button variant="outline" disabled={busy}>
          <CalendarOff size={17} aria-hidden="true" /> {busy ? "Closing…" : "Close this day"}
        </Button>
      </form>
      {closures.length > 0 && (
        <ul className="closed-days">
          {closures.map((closure) => (
            <li key={closure.place_id + closure.day}>
              <span>
                {dayText(closure.day)}
                {places.length > 1 &&
                  ` · ${places.find((place) => place.id === closure.place_id)?.name}`}
              </span>
              <Button
                type="button"
                variant="ghost"
                aria-label={`Open again on ${dayText(closure.day)}`}
                onClick={async () => {
                  if (
                    await act(
                      send(
                        "DELETE",
                        `/business/places/${closure.place_id}/closures/${closure.day}`,
                      ),
                      `Open again on ${dayText(closure.day)}.`,
                    )
                  )
                    await onChange();
                }}
              >
                <X size={16} aria-hidden="true" /> Open again
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const durations = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600, 720];
const notices = [
  { minutes: 0, label: "Until it starts" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 180, label: "3 hours before" },
  { minutes: 24 * 60, label: "1 day before" },
  { minutes: 48 * 60, label: "2 days before" },
  { minutes: 7 * 24 * 60, label: "1 week before" },
];
// What is typed stays text until it is saved.
type Draft = {
  place_id: string;
  name: string;
  description: string;
  price_per: PricePer;
  capacity: string;
  max_people: string;
  rates: { minutes: number; price: string }[];
  schedule: Schedule | null;
  step_minutes: number;
  notice_minutes: number;
};
const values = (draft: Draft) => ({
  name: draft.name.trim(),
  description: draft.description.trim(),
  capacity: Number(draft.capacity),
  max_people: Number(draft.max_people),
  rates: draft.rates
    .map((rate): Rate => ({ minutes: rate.minutes, price: Number(rate.price) }))
    .sort((a, b) => a.minutes - b.minutes),
  schedule: draft.schedule,
  step_minutes: draft.step_minutes,
  notice_minutes: draft.notice_minutes,
});
const draftOf = (offer: OwnOffer): Draft => ({
  ...offer,
  capacity: String(offer.capacity),
  max_people: String(offer.max_people),
  rates: offer.rates.map((rate) => ({ ...rate, price: String(rate.price) })),
});
function OfferForm({
  places,
  offer,
  onSaved,
}: {
  places: Place[];
  offer?: OwnOffer;
  onSaved: () => Promise<void>;
}) {
  const router = useRouter();
  const { setNotice } = useCatalog();
  const act = useAction(explain);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Draft>(() =>
    offer
      ? draftOf(offer)
      : {
          place_id: places[0].id,
          name: "",
          description: "",
          price_per: "person",
          capacity: "",
          max_people: "",
          rates: [{ minutes: 60, price: "" }],
          schedule: null,
          step_minutes: 60,
          notice_minutes: 60,
        },
  );
  const update = (part: Partial<Draft>) => setForm((before) => ({ ...before, ...part }));
  const setRate = (index: number, part: Partial<Draft["rates"][number]>) =>
    update({ rates: form.rates.map((rate, i) => (i === index ? { ...rate, ...part } : rate)) });
  const place = places.find((p) => p.id === form.place_id);
  const hasHours = !!place?.visit?.schedule && Object.keys(place.visit.schedule).length > 0;
  const each = form.price_per === "person";
  const unused = durations.find((minutes) => !form.rates.some((rate) => rate.minutes === minutes));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const changes = offer ? changedValues(values(draftOf(offer)), values(form)) : null;
    if (changes && !Object.keys(changes).length)
      return setNotice("You haven’t changed anything yet.");
    setBusy(true);
    const saved = await act(
      changes
        ? send("PATCH", `/business/offers/${offer!.id}`, changes)
        : send("POST", "/business/offers", {
            place_id: form.place_id,
            price_per: form.price_per,
            ...values(form),
          }),
      offer
        ? "Saved. Bookings already made keep their time and price."
        : place?.published
          ? "Your offer is online. Visitors can book it now."
          : "Offer saved. Visitors can book it once the page is online.",
    );
    if (saved) {
      await onSaved();
      router.push(listHref);
    } else setBusy(false);
  }
  return (
    <form className="admin-form desk-panel offer-form" onSubmit={save}>
      <h2>{offer ? `Edit ${offer.name}` : "New offer"}</h2>
      <div className="form-grid">
        {!offer && places.length > 1 && (
          <label>
            Place
            <Dropdown value={form.place_id} onChange={(e) => update({ place_id: e.target.value })}>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Dropdown>
          </label>
        )}
        <label>
          Name of the offer
          <input
            required
            maxLength={120}
            placeholder="e.g. Bowling, Escape room, Pottery class"
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
      </div>
      <label>
        Description (optional)
        <textarea
          rows={3}
          maxLength={1000}
          placeholder="What’s included, what to bring, minimum age…"
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      {offer ? (
        <p className="muted">
          {each ? "Each person pays." : "Each group pays together."} To change that, add a new offer
          and pause this one.
        </p>
      ) : (
        <fieldset className="choices is-list">
          <legend>Who pays the price?</legend>
          {(
            [
              ["person", "Each person", "A class, a tour, entry to a pool"],
              ["group", "The group, together", "A lane, a table, a room or a court"],
            ] as const
          ).map(([key, label, example]) => (
            <label key={key} className="choice">
              <input
                type="radio"
                name="price-per"
                checked={form.price_per === key}
                onChange={() => update({ price_per: key })}
              />
              <span>
                <strong>{label}</strong>
                <small>{example}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="form-grid">
        <label>
          {each
            ? "People you can welcome at the same time"
            : "Groups you can welcome at the same time"}
          <input
            required
            type="number"
            min={1}
            max={1000}
            placeholder={each ? "e.g. 20" : "e.g. 8 lanes"}
            value={form.capacity}
            onChange={(e) => update({ capacity: e.target.value })}
          />
        </label>
        <label>
          {each ? "Most people in one booking" : "Most people in one group"}
          <input
            required
            type="number"
            min={1}
            max={100}
            placeholder={each ? "e.g. 10" : "e.g. 6 per lane"}
            value={form.max_people}
            onChange={(e) => update({ max_people: e.target.value })}
          />
        </label>
      </div>
      <fieldset className="rates">
        <legend>Durations and prices</legend>
        {form.rates.map((rate, i) => (
          <div className="rate" key={i}>
            <label>
              Duration
              <Dropdown
                aria-label={`Duration ${i + 1}`}
                value={rate.minutes}
                onChange={(e) => setRate(i, { minutes: Number(e.target.value) })}
              >
                {[...new Set([...durations, rate.minutes])]
                  .sort((a, b) => a - b)
                  .map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {durationText(minutes)}
                    </option>
                  ))}
              </Dropdown>
            </label>
            <label>
              Price (MAD)
              <input
                required
                aria-label={`Price ${i + 1} (MAD)`}
                type="number"
                min={0}
                step="0.01"
                value={rate.price}
                onChange={(e) => setRate(i, { price: e.target.value })}
              />
            </label>
            {form.rates.length > 1 && (
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove duration ${i + 1}`}
                onClick={() => update({ rates: form.rates.filter((_, other) => other !== i) })}
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {form.rates.length < 6 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => update({ rates: [...form.rates, { minutes: unused ?? 60, price: "" }] })}
          >
            <Plus size={17} aria-hidden="true" /> Add a duration
          </Button>
        )}
      </fieldset>
      <div className="visit-editor">
        <fieldset>
          <legend>When can people come?</legend>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={!form.schedule}
              onChange={(e) =>
                update({ schedule: e.target.checked ? null : { ...place?.visit?.schedule } })
              }
            />
            During the opening hours of {place?.name ?? "the place"}
          </label>
          {!form.schedule && !hasHours && (
            <p role="alert">
              This place has no weekly opening hours yet.{" "}
              <Link className="text-link" href={businessHref({ edit: form.place_id })}>
                Add them to its page
              </Link>
              , or untick the box to choose the hours of this offer.
            </p>
          )}
          {form.schedule && (
            <WeeklyHours schedule={form.schedule} onChange={(schedule) => update({ schedule })} />
          )}
        </fieldset>
      </div>
      <div className="form-grid">
        <label>
          A new time starts every
          <Dropdown
            value={form.step_minutes}
            onChange={(e) => update({ step_minutes: Number(e.target.value) })}
          >
            {steps.map((step) => (
              <option key={step} value={step}>
                {durationText(step)}
              </option>
            ))}
          </Dropdown>
        </label>
        <label>
          People can book
          <Dropdown
            value={form.notice_minutes}
            onChange={(e) => update({ notice_minutes: Number(e.target.value) })}
          >
            {notices.map(({ minutes, label }) => (
              <option key={minutes} value={minutes}>
                {label}
              </option>
            ))}
          </Dropdown>
        </label>
      </div>
      <div className="actions">
        <Button disabled={busy}>
          {busy ? "Saving…" : offer ? "Save changes" : "Save this offer"}
        </Button>
        <Link className="button button-outline" href={listHref}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
