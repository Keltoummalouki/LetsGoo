import { days, shiftPeriods, type Visit } from "./visit.ts";

// When people can come, how many still fit, and what they pay.
// The server decides with this, and the pages describe things with it.

export type Schedule = NonNullable<Visit["schedule"]>;
export type Rate = { minutes: number; price: number };
// "group" is one lane, table or room, whatever the number of people in it.
export type PricePer = "person" | "group";
export type BookingStatus = "confirmed" | "cancelled";
export type BookableOffer = {
  id: string;
  name: string;
  description: string;
  price_per: PricePer;
  capacity: number;
  max_people: number;
  rates: Rate[];
};
export type Times = {
  // Only the ones with room.
  days: string[];
  date: string | null;
  times: { start: string; time: string; left: number; free: boolean }[];
};
type AnyBooking = {
  id: string;
  code: string;
  offer_name: string;
  when: When;
  people: number;
  price: number;
  status: BookingStatus;
  cancelled_by: "guest" | "business" | null;
  cancel_reason: string;
  canCancel: boolean;
  // When their ticket was scanned.
  arrived: string | null;
};
export type OwnBooking = AnyBooking & {
  place: { name: string; slug: string | null; address: string; phone: string };
};
// What the business sees of it.
export type PlaceBookingRow = AnyBooking & {
  name: string;
  phone: string;
  note: string;
  place_name: string;
};

// How far ahead people can book.
export const bookingDays = 60;
export const steps = [15, 30, 45, 60, 90, 120] as const;

const dayMinutes = 24 * 60;
const minute = 60_000;
const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Casablanca",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
// The date and time that clocks in Casablanca show. Only the server asks: Morocco changed its
// clock rules in September 2026, and phones that missed the update would be an hour off.
export function localTime(instant: Date) {
  const parts = Object.fromEntries(clock.formatToParts(instant).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}
export function addDays(date: string, count: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + count * dayMinutes * minute)
    .toISOString()
    .slice(0, 10);
}
// Clocks in Morocco are either one hour ahead of UTC or the same. A time that a clock change
// skips does not exist, so it gives null.
export function toInstant(date: string, minutes: number) {
  const wanted = Date.parse(`${date}T00:00:00Z`) + minutes * minute;
  for (const ahead of [60, 0]) {
    const guess = new Date(wanted - ahead * minute);
    const local = localTime(guess);
    if (Date.parse(`${local.date}T${local.time}:00Z`) === wanted) return guess;
  }
  return null;
}
const weekday = (date: string) => days[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];

type Plan = {
  schedule: Schedule;
  // Days off. The night after one belongs to it.
  closed: ReadonlySet<string>;
  step: number;
  minutes: number;
};
// Every start on that date which still ends before closing time.
export function startsOn(date: string, { schedule, closed, step, minutes }: Plan) {
  const starts = new Set<number>();
  // Yesterday's opening hours can run past midnight.
  for (const back of [1, 0]) {
    const opening = addDays(date, -back);
    const shift = closed.has(opening) ? undefined : schedule[weekday(opening)];
    if (!shift) continue;
    for (const { start, end } of shiftPeriods(shift))
      for (let at = start; at + minutes <= end; at += step) {
        if (Math.floor(at / dayMinutes) !== back) continue;
        const instant = toInstant(opening, at);
        if (instant) starts.add(instant.getTime());
      }
  }
  return [...starts].sort((a, b) => a - b).map((time) => new Date(time));
}

export type Taken = { starts_at: Date; ends_at: Date; units: number };
// The fullest moment between two times. Bookings that only touch do not add up.
export function mostTaken(taken: Taken[], start: Date, end: Date) {
  const during = taken.filter((b) => b.starts_at < end && b.ends_at > start);
  const moments = [start, ...during.map((b) => b.starts_at).filter((at) => at > start)];
  return Math.max(
    ...moments.map((at) =>
      during.reduce((sum, b) => (b.starts_at <= at && b.ends_at > at ? sum + b.units : sum), 0),
    ),
  );
}

type Terms = { price_per: PricePer; capacity: number; max_people: number };
// How much of the capacity these people use.
export const unitsFor = ({ price_per, max_people }: Terms, people: number) =>
  price_per === "person" ? people : Math.ceil(people / max_people);
export const mostPeople = ({ price_per, capacity, max_people }: Terms) =>
  price_per === "person" ? Math.min(capacity, max_people) : capacity * max_people;
export const totalFor = (terms: Terms, rate: Rate, people: number) =>
  Math.round(rate.price * unitsFor(terms, people) * 100) / 100;

export function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}
export const moneyText = (price: number) =>
  price === 0
    ? "Free"
    : `${price.toLocaleString("en-US", { minimumFractionDigits: price % 1 ? 2 : 0, maximumFractionDigits: 2 })} MAD`;
export const peopleText = (people: number) => (people === 1 ? "1 person" : `${people} people`);
export function dayText(date: string, style: "long" | "short" = "long") {
  return new Date(`${date}T12:00:00Z`)
    .toLocaleDateString("en-GB", {
      timeZone: "UTC",
      weekday: style,
      day: "numeric",
      month: style,
      ...(style === "long" && { year: "numeric" }),
    })
    .replace(",", "");
}
export type When = { date: string; from: string; to: string };
export function whenOf({ starts_at, ends_at }: { starts_at: Date; ends_at: Date }): When {
  const { date, time } = localTime(starts_at);
  return { date, from: time, to: localTime(ends_at).time };
}
// "Saturday 2 January 2027, 18:00–19:00"
export const whenText = ({ date, from, to }: When) => `${dayText(date)}, ${from}–${to}`;
