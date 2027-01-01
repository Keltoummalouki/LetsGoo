"use client";
import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import {
  dayText,
  durationText,
  moneyText,
  mostPeople,
  peopleText,
  totalFor,
  unitsFor,
  type BookableOffer,
  type Times,
} from "@/lib/booking";
import { useLoad } from "./use-load";
import "./booking.css";

// The choices behind a booking: how long, how many people, which day and time.
// Guests and owners use the same ones, each with their own list of times.
export function useTimePicker(offer: BookableOffer, path: string) {
  const [minutes, setMinutes] = useState(offer.rates[0].minutes);
  const [people, setPeople] = useState(Math.min(2, mostPeople(offer)));
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const query = new URLSearchParams({
    minutes: `${minutes}`,
    people: `${people}`,
    ...(date && { date }),
  });
  const times = useLoad<Times>(`${path}/${offer.id}/times?${query}`);
  // A time that no longer fits these people or this duration is not chosen anymore.
  const chosen = times.data?.times.find((time) => time.start === start && time.free);
  const rate = offer.rates.find((r) => r.minutes === minutes) ?? offer.rates[0];
  return {
    offer,
    minutes,
    setMinutes,
    people,
    setPeople,
    // Shown at once, before its times have loaded.
    day: (times.loading && date) || times.data?.date,
    setDate,
    setStart,
    times,
    chosen:
      !times.loading && times.data?.date && chosen ? { ...chosen, date: times.data.date } : null,
    total: totalFor(offer, rate, people),
  };
}
type Picker = ReturnType<typeof useTimePicker>;

export function TimePicker({ picker }: { picker: Picker }) {
  const { offer, minutes, people, times, chosen } = picker;
  const id = useId();
  const most = mostPeople(offer);
  const units = unitsFor(offer, people);
  const { data, loading, failed, reload } = times;
  return (
    <div className="time-picker">
      {offer.rates.length > 1 && (
        <fieldset className="choices">
          <legend>How long?</legend>
          {offer.rates.map((rate) => (
            <label key={rate.minutes} className="choice">
              <input
                type="radio"
                name={`${id}-minutes`}
                checked={rate.minutes === minutes}
                onChange={() => picker.setMinutes(rate.minutes)}
              />
              <span>
                <strong>{durationText(rate.minutes)}</strong>
                <small>{moneyText(rate.price)}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="people-count" role="group" aria-labelledby={`${id}-people`}>
        <strong id={`${id}-people`}>How many people?</strong>
        <button
          type="button"
          className="icon-button"
          aria-label="One person less"
          disabled={people <= 1}
          onClick={() => picker.setPeople(people - 1)}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <output aria-label={peopleText(people)}>{people}</output>
        <button
          type="button"
          className="icon-button"
          aria-label="One person more"
          disabled={people >= most}
          onClick={() => picker.setPeople(people + 1)}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
        <small>
          {offer.price_per === "group" && units > 1
            ? `Counts as ${units} groups of up to ${offer.max_people}`
            : `Up to ${most} per booking`}
        </small>
      </div>
      {failed ? (
        <p role="alert">
          We couldn’t load the times.{" "}
          <button type="button" className="text-link" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      ) : !data ? (
        <p role="status">Loading the times…</p>
      ) : !data.date ? (
        <p role="status">
          {loading ? "Loading the times…" : "Nothing is free in the next two months."}
        </p>
      ) : (
        <>
          <fieldset className="choices day-strip" aria-busy={loading}>
            <legend>Which day?</legend>
            <div>
              {(data.days.includes(data.date) ? data.days : [data.date, ...data.days].sort()).map(
                (day) => {
                  const [name, number, month] = dayText(day, "short").split(" ");
                  return (
                    <label key={day} className="choice">
                      <input
                        type="radio"
                        name={`${id}-day`}
                        aria-label={dayText(day)}
                        checked={day === picker.day}
                        onChange={() => picker.setDate(day)}
                      />
                      <span>
                        <small>{name}</small>
                        <strong>{number}</strong>
                        <small>{month}</small>
                      </span>
                    </label>
                  );
                },
              )}
            </div>
          </fieldset>
          <fieldset className="choices" aria-busy={loading}>
            <legend>{dayText(picker.day ?? data.date)}</legend>
            {data.times.length ? (
              data.times.map((time) => (
                <label key={time.start} className="choice">
                  <input
                    type="radio"
                    name={`${id}-time`}
                    // Until the new ones arrive, these belong to the previous choice.
                    disabled={loading || !time.free}
                    checked={chosen?.start === time.start}
                    onChange={() => picker.setStart(time.start)}
                  />
                  <span>
                    <strong>{time.time}</strong>
                    <small>
                      {!time.left
                        ? "Full"
                        : !time.free
                          ? `Only ${time.left} left`
                          : `${time.left} left`}
                    </small>
                  </span>
                </label>
              ))
            ) : (
              <p>Nothing on this day.</p>
            )}
          </fieldset>
        </>
      )}
    </div>
  );
}

// What a booking costs, in the words of its offer.
export function ratesText(offer: BookableOffer) {
  const each =
    offer.price_per === "person" ? "per person" : `per group of up to ${offer.max_people}`;
  return `${offer.rates.map((rate) => `${durationText(rate.minutes)}: ${moneyText(rate.price)}`).join(" · ")} · ${each}`;
}
