export const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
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
  schedule?: Partial<Record<typeof days[number], Shift>>;
  parking?: { kind: "Unknown" | "Unavailable" | "Free" | "Paid"; rate?: string };
  routes?: Partial<Record<Mode, [string, string]>>;
  franchise?: string;
  photos?: string[];
  // Keyed by activity name, matching the place's activity list.
  prices?: Record<string, { from: string; unit?: string }>;
  reservation?: (typeof reservations)[number];
  bookingUrl?: string;
};
export const reservations = ["Not needed", "Recommended", "Required"] as const;
export function visitFields(v: Visit) {
  for (const link of [v.googleMapsUrl, v.wazeUrl]) {
    if (link && !/^https:\/\//i.test(link)) throw new Error("Use an HTTPS share link for the map location.");
  }
  if (v.bookingUrl && !/^https:\/\//i.test(v.bookingUrl)) throw new Error("Use an HTTPS link for reservations.");
  if (v.photos?.some(photo => !/^https:\/\//i.test(photo))) throw new Error("Use HTTPS links for photos.");
  for (const [name, price] of Object.entries(v.prices ?? {})) {
    if (!(price.from.trim() && Number(price.from) >= 0)) throw new Error("Enter a price in MAD for " + name + ".");
  }
  const fields: { hours?: string; parking?: string; transport?: string } = {};
  if (v.schedule) fields.hours = days.map(day => {
    const shift = v.schedule?.[day];
    if (!shift) return day + ": Closed";
    if (!(shift.open && shift.close && shift.open < shift.close)) throw new Error(day + ": closing time must follow opening time.");
    if (!shift.pause) return day + ": " + shift.open + "–" + shift.close;
    const {start, end} = shift.pause;
    if (!(shift.open < start && start < end && end < shift.close)) throw new Error(day + ": the midday break must fall inside opening hours.");
    return day + ": " + shift.open + "–" + start + ", " + end + "–" + shift.close;
  }).join("\n");
  if (v.parking) {
    const {kind,rate} = v.parking;
    if (kind === "Paid" && rate !== undefined && !(rate.trim() && Number.isFinite(Number(rate)) && Number(rate) > 0)) throw new Error("Enter the hourly parking rate in MAD.");
    fields.parking = kind === "Paid" ? (rate === undefined ? "Paid parking · hourly rate unknown" : "Paid parking · " + rate + " MAD/hour") : {Unknown:"Parking unconfirmed",Unavailable:"No parking",Free:"Free parking"}[kind];
  }
  if (v.routes) fields.transport = (Object.keys(routes) as Mode[]).flatMap(mode => {
    const pair = v.routes?.[mode];
    if (!pair) return [];
    if (pair.some(value => !value.trim())) throw new Error("Complete both " + mode + " fields.");
    return [mode + " · " + routes[mode].map((label,i) => label + ": " + pair[i].trim()).join(" · ")];
  }).join("\n");
  return fields;
}

export function casablancaNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Casablanca", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return { day: part("weekday") as typeof days[number], time: part("hour") + ":" + part("minute") };
}
// Only a weekly schedule can answer this; free-text hours cannot.
export function openStatus(schedule: Visit["schedule"], now = new Date()) {
  if (!schedule || !days.some(day => schedule[day])) return null;
  const { day, time } = casablancaNow(now);
  const shift = schedule[day];
  if (shift && time < shift.close) {
    if (time < shift.open) return { open: false, detail: "Opens " + shift.open };
    if (!shift.pause || time >= shift.pause.end) return { open: true, detail: "Until " + shift.close };
    if (time < shift.pause.start) return { open: true, detail: "Until " + shift.pause.start };
    return { open: false, detail: "Opens " + shift.pause.end };
  }
  const today = days.indexOf(day);
  for (let ahead = 1; ahead <= 7; ahead++) {
    const name = days[(today + ahead) % 7];
    const next = schedule[name];
    if (next) return { open: false, detail: "Opens " + (ahead === 1 ? "tomorrow" : name) + " " + next.open };
  }
  return null;
}
