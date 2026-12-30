import type { Candidate } from "./catalog.ts";

export const groups = ["Solo", "Couple", "Friends", "Family"] as const;
export const moods = ["play", "train", "eat", "chill", "watch"] as const;
export type Group = (typeof groups)[number];
export type Mood = (typeof moods)[number];
export type Plan = {
  group: Group;
  // Only asked of families.
  kids: boolean;
  // The average of everyone going, for those who say.
  age?: number;
  // MAD per person.
  budget: number;
  // Has a car or a motorbike.
  motorized: boolean;
  // At least one.
  moods: Mood[];
  // Empty while the catalog covers a single city.
  city: string;
};
export type Answers = {
  group?: Group;
  kids?: boolean;
  age?: number;
  budget?: number;
  motorized?: boolean;
  moods: Mood[];
  city: string;
};
export const maxAge = 99;
export const maxBudget = 10000;

type Params = Pick<URLSearchParams, "get" | "getAll">;
function whole(text: string | null, min: number, max: number) {
  if (!text || !/^\d+$/.test(text)) return undefined;
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}
const yesNo = (text: string | null) =>
  text === "yes" ? true : text === "no" ? false : undefined;

// Answers live in the URL, so a result can be shared and the back button works.
export function readAnswers(params: Params): Answers {
  const chosen = params.getAll("mood");
  return {
    group: groups.find((group) => group === params.get("group")),
    kids: yesNo(params.get("kids")),
    age: whole(params.get("age"), 1, maxAge),
    budget: whole(params.get("budget"), 0, maxBudget),
    motorized: yesNo(params.get("motorized")),
    moods: moods.filter((mood) => chosen.includes(mood)),
    city: params.get("city") ?? "",
  };
}
// Null until every question but the age has an answer.
export function completePlan(answers: Answers): Plan | null {
  const { group, age, budget, motorized, moods, city } = answers;
  if (!group || !moods.length || budget === undefined || motorized === undefined) return null;
  if (group === "Family" && answers.kids === undefined) return null;
  return { group, kids: group === "Family" && !!answers.kids, age, budget, motorized, moods, city };
}
export function planHref(plan: Plan, edit = false) {
  const params = new URLSearchParams({ group: plan.group });
  if (plan.group === "Family") params.set("kids", plan.kids ? "yes" : "no");
  if (plan.age !== undefined) params.set("age", String(plan.age));
  params.set("budget", String(plan.budget));
  params.set("motorized", plan.motorized ? "yes" : "no");
  for (const mood of plan.moods) params.append("mood", mood);
  if (plan.city) params.set("city", plan.city);
  if (edit) params.set("edit", "1");
  return `/plan?${params}`;
}

// Places have no mood field, so their activities decide.
const moodWords: Record<Mood, RegExp> = {
  play: /bowling|billiard|arcade|games?\b|virtual reality|\bvr\b|karaoke|karting|trampoline|laser|escape|playground|play area|\brides?\b|bumper|fun park|water slide|wave pool|skatepark|p[ée]tanque/i,
  train:
    /jogging|\brun(ning)?\b|fitness|exercise|swim|surf|padel|paddle|tennis|football|golf|driving range|horse riding|climb|boulder|yoga|cycling|\bbik(e|ing)|hik(e|ing)|skatepark|trampoline|\bsports?\b|\bgym/i,
  eat: /food|restaurant|breakfast|brunch|lunch|dinner|pastr|bakery|coffee|caf[ée]|picnic|cuisine|dining|ice cream/i,
  chill:
    /coffee|caf[ée]|\btea\b|pastr|breakfast|brunch|ice cream|lounge|terrace|rooftop|relax|\breading\b|\bspa\b|hammam|picnic|garden|sunset|\bviews?\b|\bbeach|seafront/i,
  // Not "Show-jumping".
  watch:
    /\bfilms?\b|movie|cinema|theat(re|er)|concert|comedy|\bshows?\b(?!-)|live (events?|music)|opera|spectacle|screening/i,
};
// Swings are for children; a skatepark is not.
const childrenOnly = /playground|play area|toddler/i;
const homeCategory: Partial<Record<Mood, string>> = {
  play: "Entertainment",
  train: "Sports & activities",
};
// Nor do they have an age range. Age only moves places up or down, never out,
// except that a group of children is only sent to kid-friendly places.
const forChildren = /playground|play area|toddler|\brides?\b|bumper|zoo|beach|slide/i;
const lively =
  /trampoline|skatepark|arcade|laser|virtual reality|escape|karaoke|karting|surf|slide|\brides?\b|games?\b|climb/i;
const calm =
  /walk|garden|art\b|architect|golf|p[ée]tanque|photograph|sunset|view|breakfast|restaurant|moroccan|market|yoga|picnic/i;
const childAge = 13;
const youngAge = 30;
const calmAge = 50;

const activitiesOf = (place: Candidate) =>
  place.activities.split(",").map((name) => name.trim()).filter(Boolean);

export type Reason = { good: boolean; text: string };
type Judged = { score: number; reason?: Reason };

const withChildren = (plan: Plan) =>
  plan.kids || (plan.age !== undefined && plan.age < childAge);

function judgeAge(plan: Plan, activities: string[]): Judged {
  const share = (words: RegExp) =>
    activities.filter((name) => words.test(name)).length / (activities.length || 1);
  if (withChildren(plan))
    return { score: 12 * share(forChildren) + 6 * share(lively) };
  if (plan.age === undefined) return { score: 0 };
  if (plan.age < youngAge) {
    const score = 12 * share(lively);
    return { score, reason: score >= 6 ? { good: true, text: "Lively, for a young group" } : undefined };
  }
  if (plan.age < calmAge) return { score: 0 };
  const score = 12 * share(calm) - 15 * share(lively);
  return { score, reason: score >= 6 ? { good: true, text: "An easy pace" } : undefined };
}
function judgeTravel(plan: Plan, place: Candidate): Judged {
  const carOnly = /reached by car/i.test(place.transport);
  if (plan.motorized) {
    const parking = place.parking.split(/[.\n]/)[0].trim();
    if (/^no parking/i.test(parking))
      return { score: -5, reason: { good: false, text: "No parking" } };
    if (!parking || /confirm|verif|check|var(y|ies)/i.test(parking))
      return { score: carOnly ? 5 : 0, reason: { good: false, text: "Parking not confirmed" } };
    return { score: 5, reason: { good: true, text: parking } };
  }
  if (carOnly)
    return { score: -25, reason: { good: false, text: "Hard to reach without a car; plan a taxi" } };
  // Written by visitFields() in visit.ts: "Tramway · Line: T2 · Station: Anfa Clubs".
  const route = place.transport
    .split("\n")
    .find((line) => /^(Tramway|Bus|Busway|Grand taxi) · /.test(line));
  if (route)
    return { score: 15, reason: { good: true, text: route.replace(/ · [^:·]+: /g, " · ") } };
  const km = place.transport.match(/about ([\d.]+) km/)?.[1];
  if (km)
    return {
      score: Math.max(0, 8 - 3 * Number(km)),
      reason: { good: false, text: `Nearest tram stop is about ${km} km away` },
    };
  return { score: 0, reason: { good: false, text: "Check the route before you leave" } };
}
function judgePrice(plan: Plan, place: Candidate, met: Mood[]): Judged {
  if (place.price === null)
    return { score: 0, reason: { good: false, text: "Check that the price fits your budget" } };
  if (place.price === 0) {
    if (met.includes("eat"))
      return { score: 8, reason: { good: false, text: "Free to enter; food costs extra" } };
    // Walking into a mall is free. What is inside it is not.
    if (place.category === "Shopping & leisure")
      return { score: 0, reason: { good: false, text: "Free to enter; activities cost extra" } };
    return { score: 8 };
  }
  // Someone ready to spend more would rather not see only the cheapest places.
  return {
    score: 8 + (6 * place.price) / plan.budget,
    reason: { good: true, text: `Starting price fits your ${plan.budget} MAD budget` },
  };
}

export type Suggestion = { place: Candidate; fitsMood: boolean; reasons: Reason[] };

const allowed = (plan: Plan, place: Candidate) =>
  (!plan.city || place.city === plan.city) &&
  place.audience.includes(plan.group) &&
  (place.kid_friendly || !withChildren(plan)) &&
  // An unconfirmed price might fit, unless only free places will do.
  (place.price === null ? plan.budget > 0 : place.price <= plan.budget);

// Company, children and budget are never bent. When too few places match any of
// the moods, the closest others fill in, and say so.
export function suggest(plan: Plan, places: Candidate[], count = 3): Suggestion[] {
  const ranked = places
    .filter((place) => allowed(plan, place))
    .map((place) => {
      const activities = activitiesOf(place);
      const suitable = activities.filter(
        (name) => withChildren(plan) || !childrenOnly.test(name),
      );
      const met = plan.moods.filter((mood) =>
        suitable.some((name) => moodWords[mood].test(name)),
      );
      const fitting = suitable.filter((name) =>
        met.some((mood) => moodWords[mood].test(name)),
      );
      const fitsMood = fitting.length > 0;
      const age = judgeAge(plan, activities);
      const travel = judgeTravel(plan, place);
      const price = judgePrice(plan, place, met);
      const score =
        (20 * fitting.length) / (activities.length || 1) +
        (plan.moods.some((mood) => homeCategory[mood] === place.category) ? 5 : 0) +
        (place.rating === null ? 0 : 2 * (place.rating - 3)) +
        age.score +
        travel.score +
        price.score;
      const reasons = [
        fitsMood
          ? { good: true, text: fitting.slice(0, 3).join(", ") }
          : { good: false, text: "Not quite what you feel like" },
        plan.kids ? { good: true, text: "Kid-friendly" } : undefined,
        age.reason,
        price.reason,
        travel.reason,
      ].filter((reason) => reason !== undefined);
      return { place, met, fitsMood, reasons, score };
    })
    .sort(
      (a, b) =>
        Number(b.fitsMood) - Number(a.fitsMood) ||
        b.score - a.score ||
        a.place.name.localeCompare(b.place.name),
    );
  // Three branches of one chain would be one idea, not three.
  const chains = new Set<string>();
  const left = ranked.filter(({ place: { franchise } }) => {
    if (!franchise) return true;
    if (chains.has(franchise)) return false;
    chains.add(franchise);
    return true;
  });
  // Someone who picked food and films should see both, so a mood that has no
  // place yet goes before a better score.
  const found: typeof left = [];
  while (found.length < count && left.length) {
    const missing = plan.moods.filter((mood) => !found.some(({ met }) => met.includes(mood)));
    const next = left.findIndex(({ met }) => met.some((mood) => missing.includes(mood)));
    found.push(...left.splice(Math.max(0, next), 1));
  }
  return found.map(({ place, fitsMood, reasons }) => ({ place, fitsMood, reasons }));
}
