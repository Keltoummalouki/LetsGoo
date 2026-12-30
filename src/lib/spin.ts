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

const fullTurns = 5;
// The angle that brings a slice under the pointer, always turning clockwise.
// Slice 0 is centered under the pointer when the angle is 0.
export function spinTo(from: number, slice: number, slices: number, random = Math.random) {
  const width = 360 / slices;
  // Stop somewhere inside the slice, clear of its edges.
  const drift = (random() - 0.5) * 0.6 * width;
  const ahead = (((-slice * width + drift - from) % 360) + 360) % 360;
  return from + fullTurns * 360 + ahead;
}
