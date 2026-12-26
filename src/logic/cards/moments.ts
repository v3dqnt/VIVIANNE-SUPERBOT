import { clock, day as past } from '../when';
import type { Item } from './card';

const DAY = 86_400_000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The day, also when it is still to come: `when.ts` calls all of those today. */
export function dayOf(at: number, now: number): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((start(at) - start(now)) / DAY);
  const year = new Date(at).getFullYear();
  if (days === 0 || days === -1) return past(at, now);
  if (days === 1) return 'Tomorrow';
  if (days > 1 && days < 7) return DAYS[new Date(at).getDay()]!;
  // Far from now, so that it names the date.
  const date = past(at, at + 9 * DAY);
  return year === new Date(now).getFullYear() ? date : `${date} ${year}`;
}

/** When something was, as short as it can be: the time today, the day before that. */
export const moment = (at: number, now: number, wholeDay?: boolean) => {
  const day = dayOf(at, now);
  return day === 'Today' && !wholeDay ? clock(at) : day;
};

/** When an event is: `Tomorrow, 10:00 to 10:30`. */
export function span({ at = 0, until, day }: Pick<Item, 'at' | 'until' | 'day'>, now: number): string {
  const from = dayOf(at, now);
  const to = until === undefined ? from : dayOf(until, now);
  if (day) return from === to ? `${from}, all day` : `${from} to ${to}`;
  return `${from}, ${clock(at)}${until === undefined || until <= at ? '' : ` to ${to === from ? '' : `${to}, `}${clock(until)}`}`;
}
