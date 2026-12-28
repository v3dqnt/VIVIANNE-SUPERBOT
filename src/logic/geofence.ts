import { metres, type Point } from './cards/places';

/** Reminders that come when the person reaches a place: how near counts as there, and when that is new. */
export const RADIUS = 150;
export const SMALLEST = 50;
export const LARGEST = 5_000;
/** A phone's idea of where it is wanders a little, so leaving takes this much more than the circle. */
const MARGIN = 50;

export { metres };

/** The circle asked for, kept between the smallest a phone can tell and a town. */
export function radiusOf(asked: unknown): number {
  const m = Math.round(Number(asked));
  return Number.isFinite(m) && m > 0 ? Math.min(LARGEST, Math.max(SMALLEST, m)) : RADIUS;
}

export const inside = (place: Point & { radius: number }, at: Point) => metres(place, at) <= place.radius;

/**
 * Where they are now, against where they were. `undefined` before is not known yet, and counts as away. It comes once on
 * entering; standing there, or wandering near the edge, does not bring it again until they have clearly left.
 */
export function step(place: Point & { radius: number }, was: boolean | undefined, at: Point): { inside: boolean; entered: boolean } {
  const far = metres(place, at);
  if (was) return { inside: far <= place.radius + MARGIN, entered: false };
  const now = far <= place.radius;
  return { inside: now, entered: now };
}
