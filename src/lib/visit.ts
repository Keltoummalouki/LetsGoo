export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export type Shift = { open: string; close: string; pause?: { start: string; end: string } };
export const routes = {
  Tramway: ["Line", "Station"],
  Bus: ["Line", "Stop"],
  Busway: ["Line", "Final station"],
  "Grand taxi": ["Departure point", "Arrival point"],
} as const;
export type Mode = keyof typeof routes;
export type Visit = {
  googleMapsUrl?: string;
  wazeUrl?: string;
  schedule?: Partial<Record<(typeof days)[number], Shift>>;
  parking?: { kind: "Unknown" | "Unavailable" | "Free" | "Paid"; rate?: string };
  routes?: Partial<Record<Mode, [string, string]>>;
  franchise?: string;
  photos?: string[];
  // Keyed by activity name, matching the place's activity list.
  prices?: Record<string, { from: string; unit?: string }>;
  reservation?: (typeof reservations)[number];
  bookingUrl?: string;
  // Shown to visitors, unlike the address we write to the owner at.
  email?: string;
  social?: Partial<Record<Network, string>>;
  entry?: (typeof entryKinds)[number][];
  facilities?: (typeof facilities)[number][];
};
// What people need to get in, where it isn’t free.
export const entryKinds = ["Tickets", "Pass", "Card", "Bracelet"] as const;
export const facilities = [
  "Toilets",
  "Wi-Fi",
  "Food and drinks",
  "Terrace",
  "Air conditioning",
  "Wheelchair access",
  "Prayer room",
  "Changing rooms",
  "Lockers",
  "Baby changing",
  "Card payment",
] as const;
export const networks = {
  instagram: { label: "Instagram", host: "instagram.com", page: "https://www.instagram.com/" },
  tiktok: { label: "TikTok", host: "tiktok.com", page: "https://www.tiktok.com/@" },
  facebook: { label: "Facebook", host: "facebook.com", page: "https://www.facebook.com/" },
} as const;
export type Network = keyof typeof networks;
// Takes a name such as @letsgoo, or a link. Empty when it leads anywhere else.
export function socialLink(network: Network, text: string) {
  const { host, page } = networks[network];
  const value = text.trim();
  const ours = (name: string) => name === host || name.endsWith(`.${host}`);
  if (/^@?\w[\w.-]{0,59}$/.test(value))
    return ours(value.toLowerCase()) ? "" : page + value.replace("@", "");
  const address = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(address)) return "";
  const { hostname, pathname, search } = new URL(address);
  if (!ours(hostname) || pathname === "/") return "";
  // Some Facebook pages are only a number after the question mark. Elsewhere it is tracking.
  return `https://${hostname}${pathname}${network === "facebook" ? search : ""}`;
}
export const reservations = ["Not needed", "Recommended", "Required"] as const;
// A closing time earlier than the opening time falls on the next day.
export const closesNextDay = (shift: Shift) => shift.close < shift.open;
const dayMinutes = 24 * 60;
function minutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}
// Minutes since midnight on the opening day, running past 24 hours when needed.
function shiftMinutes(shift: Shift) {
  const open = minutes(shift.open);
  const after = (time: string) => minutes(time) + (time < shift.open ? dayMinutes : 0);
  return {
    open,
    close: after(shift.close),
    pause: shift.pause && { start: after(shift.pause.start), end: after(shift.pause.end) },
  };
}
// When it is open, in minutes since midnight on the opening day.
export function shiftPeriods(shift: Shift) {
  const { open, close, pause } = shiftMinutes(shift);
  return pause
    ? [
        { start: open, end: pause.start },
        { start: pause.end, end: close },
      ]
    : [{ start: open, end: close }];
}
export function visitFields(v: Visit) {
  for (const link of [v.googleMapsUrl, v.wazeUrl]) {
    if (link && !/^https:\/\//i.test(link))
      throw new Error("Use an HTTPS share link for the map location.");
  }
  if (v.bookingUrl && !/^https:\/\//i.test(v.bookingUrl))
    throw new Error("Use an HTTPS link for reservations.");
  if (v.photos?.some((photo) => !/^(https:\/\/|\/images\/|\/uploads\/)/i.test(photo)))
    throw new Error("Use HTTPS links for photos.");
  for (const [name, price] of Object.entries(v.prices ?? {})) {
    if (!(price.from.trim() && Number(price.from) >= 0))
      throw new Error("Enter a price in MAD for " + name + ".");
  }
  const fields: { hours?: string; parking?: string; transport?: string } = {};
  if (v.schedule)
    fields.hours = days
      .map((day) => {
        const shift = v.schedule?.[day];
        if (!shift) return day + ": Closed";
        if (!shift.open || !shift.close)
          throw new Error(day + ": enter an opening and a closing time.");
        if (shift.open === shift.close)
          throw new Error(day + ": opening and closing times must differ.");
        if (!shift.pause) return day + ": " + shift.open + "–" + shift.close;
        const { start, end } = shift.pause;
        const span = shiftMinutes(shift);
        if (!(
          start &&
          end &&
          span.pause &&
          span.open < span.pause.start &&
          span.pause.start < span.pause.end &&
          span.pause.end < span.close
        ))
          throw new Error(day + ": the break must fall inside opening hours.");
        return day + ": " + shift.open + "–" + start + ", " + end + "–" + shift.close;
      })
      .join("\n");
  if (v.parking) {
    const { kind, rate } = v.parking;
    if (
      kind === "Paid" &&
      rate !== undefined &&
      !(rate.trim() && Number.isFinite(Number(rate)) && Number(rate) > 0)
    )
      throw new Error("Enter the hourly parking rate in MAD.");
    fields.parking =
      kind === "Paid"
        ? rate === undefined
          ? "Paid parking · hourly rate unknown"
          : "Paid parking · " + rate + " MAD/hour"
        : { Unknown: "Parking unconfirmed", Unavailable: "No parking", Free: "Free parking" }[kind];
  }
  if (v.routes)
    fields.transport = (Object.keys(routes) as Mode[])
      .flatMap((mode) => {
        const pair = v.routes?.[mode];
        if (!pair) return [];
        if (pair.some((value) => !value.trim()))
          throw new Error("Complete both " + mode + " fields.");
        return [
          mode + " · " + routes[mode].map((label, i) => label + ": " + pair[i].trim()).join(" · "),
        ];
      })
      .join("\n");
  return fields;
}

export function casablancaNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Casablanca",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: part("weekday") as (typeof days)[number],
    time: part("hour") + ":" + part("minute"),
  };
}
// Only a weekly schedule can answer this; free-text hours cannot.
export function openStatus(schedule: Visit["schedule"], now = new Date()) {
  if (!schedule || !days.some((day) => schedule[day])) return null;
  const { day, time } = casablancaNow(now);
  const today = days.indexOf(day);
  const current = minutes(time);
  // Start from yesterday, whose shift may still be running after midnight.
  for (let ahead = -1; ahead <= 7; ahead++) {
    const shift = schedule[days[(today + ahead + 7) % 7]];
    if (!shift) continue;
    const { open, close, pause } = shiftMinutes(shift);
    const periods = pause
      ? [
          { start: open, end: pause.start, opens: shift.open, closes: shift.pause!.start },
          { start: pause.end, end: close, opens: shift.pause!.end, closes: shift.close },
        ]
      : [{ start: open, end: close, opens: shift.open, closes: shift.close }];
    for (const { start, end, opens, closes } of periods) {
      const offset = ahead * dayMinutes;
      if (current >= end + offset) continue;
      if (current >= start + offset) return { open: true, detail: "Until " + closes };
      const wait = Math.floor((start + offset) / dayMinutes);
      const when = wait === 0 ? "" : wait === 1 ? "tomorrow " : days[(today + wait) % 7] + " ";
      return { open: false, detail: "Opens " + when + opens };
    }
  }
  return null;
}
