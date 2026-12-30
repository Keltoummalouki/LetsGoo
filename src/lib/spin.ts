// Every place is equally likely, except the one already on screen.
export function pickRandom<T extends { id: string }>(
  places: T[],
  previousId?: string,
  random = Math.random,
): T | undefined {
  const others = places.filter((place) => place.id !== previousId);
  const pool = others.length ? others : places;
  return pool[Math.floor(random() * pool.length)];
}

// A wheel with very few slices barely looks like it turns, so slices repeat.
export function wheelSlices(categories: string[], least = 6) {
  if (!categories.length) return [];
  const rounds = Math.ceil(least / categories.length);
  return Array.from({ length: rounds }, () => categories).flat();
}

export const wrap = (n: number, size: number) => ((n % size) + size) % size;
const fullTurns = 5;
// The angle that brings a slice under the pointer. The wheel turns clockwise, or
// the other way when way is -1. Slice 0 is centered under the pointer at angle 0.
export function spinTo(
  from: number,
  slice: number,
  slices: number,
  random = Math.random,
  way = 1,
) {
  const width = 360 / slices;
  // Stop somewhere inside the slice, clear of its edges.
  const drift = (random() - 0.5) * 0.6 * width;
  const ahead = wrap((-slice * width + drift - from) * way, 360);
  return from + way * (fullTurns * 360 + ahead);
}

// The pegs stand between the slices. Each one meets the pointer, pushes it over for
// a few degrees, then slips past.
const pegReach = (width: number) => Math.min(5, width * 0.15);
// How far a peg holds the pointer aside, from 0 to 1.
export function pegPush(angle: number, slices: number, way = 1) {
  const width = 360 / slices;
  const since = wrap(angle * way + width / 2, width);
  return since < pegReach(width) ? since / pegReach(width) : 0;
}

// Where the wheel and its pointer are at evenly spaced moments of a spin. The wheel
// is drawn back, let go, then slows down. A wheel thrown by hand is already moving.
export function spinFrames(
  from: number,
  to: number,
  slices: number,
  count: number,
  thrown = false,
) {
  const way = Math.sign(to - from);
  const width = 360 / slices;
  const letGo = thrown ? 0 : 0.08;
  const back = thrown ? 0 : way * 0.2 * width;
  const pegsPast = (angle: number) =>
    Math.floor((angle * way + width / 2 - pegReach(width)) / width);
  const wheel: number[] = [];
  const pointer: number[] = [];
  let lean = 0;
  let past = pegsPast(from);
  for (let i = 0; i <= count; i++) {
    const time = i / count;
    let angle: number;
    if (time < letGo) angle = from - back * (1 - (1 - time / letGo) ** 2);
    else {
      angle = to - (to - from + back) * (1 - (time - letGo) / (1 - letGo)) ** 3;
      // A fast wheel takes a peg past between two moments. Once free, the pointer
      // springs back.
      lean =
        pegsPast(angle) > past
          ? 1
          : Math.max(pegPush(angle, slices, way), lean * 0.8);
    }
    past = pegsPast(angle);
    wheel.push(angle);
    // Pegs carry its tip along, which tilts it against the turn.
    pointer.push(-way * lean);
  }
  return { wheel, pointer };
}
