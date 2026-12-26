import type { Card, Item } from '../logic/cards/card';
import { far, long, type Point } from '../logic/cards/places';
import type { Desk } from './desk';
import type { By } from './places';

const HERE = /^(me|here|my (current )?(location|place|position)|current location|near me|nearby)?$/i;
const NOWHERE = 'Error: where they are is not known. The phone was not allowed to say, or it could not find out. Ask for a place or an area.';
const point = (i: Item): Point => ({ lat: i.lat!, lon: i.lon! });
const told = (i: Item, n: number) => `${n + 1}. ${[i.title, ...(i.facts ?? []), i.place].filter(Boolean).join(', ')}`;

export type Found = { text: string; card?: Card; failed?: boolean };

/** Places and ways, for a turn and for the button on a card. */
export function maps(desk: Desk) {
  const { places, where } = desk.deps;

  async function find(what: string, near: string): Promise<Found> {
    if (!what) return { text: 'Error: it needs what to look for.', failed: true };
    // Named without an area, it may be anywhere in the world; a kind of place is only ever wanted near something.
    let from: Point | null = null;
    if (near && !HERE.test(near)) {
      const area = await places.one(near);
      if (!area) return { text: `Error: ${near} is not on the map.`, failed: true };
      from = point(area);
    } else if (near) {
      from = await where();
      if (!from) return { text: NOWHERE, failed: true };
    }
    const items = await places.find(what, from);
    if (!items.length) return { text: 'Nothing like that is on the map there. It may still exist: this map is made by volunteers.' };
    return { text: `${items.map(told).join('\n')}\nThe map does not say what is open now, or how good a place is.`, card: { kind: 'place', app: 'map', items } };
  }

  async function way(from: string | Point, to: string | Item, by: By): Promise<Found> {
    const start = typeof from !== 'string' ? from : HERE.test(from) ? await where() : null;
    if (!start && typeof from === 'string' && HERE.test(from)) return { text: NOWHERE, failed: true };
    const begin = start ?? (await places.one(from as string).then((i) => i && point(i)));
    const end = typeof to === 'string' ? await places.one(to, begin) : to;
    if (!begin || !end) return { text: `Error: ${begin ? to : from} is not on the map.`, failed: true };
    const route = await places.way(begin, point(end), by);
    if (!route) return { text: 'Error: there is no way between them by that means.', failed: true };
    return { text: `To ${[end.title, end.place].filter(Boolean).join(', ')}: ${far(route.metres)}, about ${long(route.seconds)} ${{ walk: 'on foot', cycle: 'by bicycle', drive: 'by car, without traffic' }[by]}.`, card: { kind: 'place', app: 'map', items: [end], route } };
  }
  return { find, way };
}
export type Maps = ReturnType<typeof maps>;
