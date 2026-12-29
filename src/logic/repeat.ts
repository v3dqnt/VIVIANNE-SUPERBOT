/** Reminders that come again: each day, or each day from Monday to Friday, at the same time on the person's clock. */
export type Every = 'day' | 'weekday';

export const isEvery = (value: unknown): value is Every => value === 'day' || value === 'weekday';

/** A long time away is not a reason to loop for ever: past this many days it starts again from now. */
const MOST_DAYS = 400;

/** The next time after `now` that one set for `at` comes again. Same hour and minute, so a clock change keeps the hour. */
export function nextAt(at: number, every: Every, now: number): number {
  const next = new Date(at);
  const time = [next.getHours(), next.getMinutes(), next.getSeconds(), next.getMilliseconds()] as const;
  if (now - at > MOST_DAYS * 86_400_000) {
    const today = new Date(now);
    next.setFullYear(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  }
  const weekend = () => every === 'weekday' && (next.getDay() === 0 || next.getDay() === 6);
  // A nonexistent time during a spring clock change can move the Date forward.
  // Restore the requested wall time on each subsequent day.
  do {
    next.setDate(next.getDate() + 1);
    next.setHours(...time);
  }
  while (next.getTime() <= now || weekend());
  return next.getTime();
}

/** The list once the one with `id` has come: gone, or, if it comes again, there at its next time. Kept in order. */
export function afterDue<R extends { id: string; at: number; every?: Every }>(list: R[], id: string, now: number): R[] {
  const done = list.find((r) => r.id === id);
  const rest = list.filter((r) => r.id !== id);
  if (!done?.every) return rest;
  return [...rest, { ...done, at: nextAt(done.at, done.every, now) }].sort((a, b) => a.at - b.at);
}

/** "every day", "every weekday", or nothing. */
export const spokenEvery = (every?: Every) => (every === 'day' ? 'every day' : every === 'weekday' ? 'every weekday' : '');
