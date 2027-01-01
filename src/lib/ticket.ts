import { dayText, type When } from "./booking.ts";

// A ticket is a booking or a pass, shown as a QR code that opens its page.

export type TicketState =
  // Can come in now.
  | "ready"
  // A pass that is not paid yet.
  | "waiting"
  // A booking for another day.
  | "early"
  | "used"
  | "over"
  | "cancelled";
export type Ticket = {
  code: string;
  kind: "booking" | "pass";
  title: string;
  price: number;
  state: TicketState;
  place: { name: string; slug: string | null; address: string; phone: string };
  // Bookings.
  when: When | null;
  people: number | null;
  // Passes. null entries are unlimited.
  entries: number | null;
  left: number | null;
  days: number | null;
  valid_until: string | null;
};
export type Entry = { people: number; date: string; time: string };
// What the business sees when it scans one.
export type ScannedTicket = Ticket & {
  id: string;
  name: string;
  phone: string;
  note: string;
  // The latest first.
  entered: Entry[];
  canUndo: boolean;
};

export type Plan = {
  id: string;
  name: string;
  description: string;
  price: number;
  // null is unlimited.
  entries: number | null;
  // Counted from the day it is paid.
  days: number;
};
export type OwnPlan = Plan & { place_id: string; active: boolean; sold: number };
export type PassRow = Ticket & {
  id: string;
  name: string;
  phone: string;
  cancel_reason: string;
  cancelled_by: "guest" | "business" | null;
};
export type OwnPass = Omit<PassRow, "name" | "phone">;

type Booking = {
  status: "confirmed" | "cancelled";
  checked_in_at: Date | null;
  starts_at: Date;
  ends_at: Date;
};
// Guests can arrive early on their day. today is the date in Casablanca.
export function bookingState(b: Booking, day: string, today: string, now: Date): TicketState {
  if (b.status === "cancelled") return "cancelled";
  if (b.checked_in_at) return "used";
  if (day > today) return "early";
  return day === today || b.ends_at > now ? "ready" : "over";
}
type Pass = { status: "waiting" | "active" | "cancelled"; valid_until: string | null };
export function passState(pass: Pass, left: number | null, today: string): TicketState {
  if (pass.status !== "active") return pass.status;
  if (left !== null && left <= 0) return "used";
  return pass.valid_until! < today ? "over" : "ready";
}

// Reads a scanned link, or a code someone typed. "" when it is not one of ours.
export function readCode(text: string) {
  const code = (/\/tickets\/([^/?#]+)/.exec(text)?.[1] ?? text).replace(/[\s-]/g, "").toUpperCase();
  return /^(P?[2-9A-HJKMNP-TV-Z]{8})$/.test(code) ? code : "";
}
export const ticketPath = (code: string) => `/tickets/${code}`;

const countText = (count: number) => (count === 1 ? "1 entry" : `${count} entries`);
export const planText = ({ entries, days }: Pick<Plan, "entries" | "days">) =>
  `${entries === null ? "Unlimited entries" : countText(entries)} · ${days === 1 ? "valid for one day" : `valid for ${days} days`}`;
export function passText({
  entries,
  left,
  days,
  valid_until,
}: Pick<Ticket, "entries" | "left" | "days" | "valid_until">) {
  if (!valid_until) return planText({ entries, days: days! });
  return `${entries === null ? "Unlimited entries" : `${left} of ${countText(entries)} left`} · until ${dayText(valid_until)}`;
}
