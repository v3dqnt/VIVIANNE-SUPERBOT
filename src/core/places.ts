import type { Card, Item } from '../logic/cards/card';
import { card } from '../logic/cards/card';
import { placesOf, type Point, tagOf } from '../logic/cards/places';

/**
 * Finding places and ways, in OpenStreetMap's open data: Photon finds, the routing servers of FOSSGIS find the way.
 * Both are free, need no key, and ask for fairness: one request a second, never while somebody types. Nothing about the
 * person goes there but the words looked for and, for "near me", where they are to about a hundred metres.
 */
const PHOTON = 'https://photon.komoot.io';
const ROUTES = 'https://routing.openstreetmap.de';
const WHO = { 'User-Agent': 'VivianneSuperbot/1.0 (Android; github.com/v3dqnt/VIVIANNE-SUPERBOT)', Accept: 'application/json' };
const GAP_MS = 1_000;
const WAIT_MS = 15_000;
const MOST_KEPT = 60;
const FOUND = 8;
/** How far around is looked, in kilometres: a little first, more only when nothing is there. */
const NEAR = [2, 12, 50];

export type By = 'walk' | 'cycle' | 'drive';
const WAYS: Record<By, string> = { walk: 'foot', cycle: 'bike', drive: 'car' };

/** About a hundred metres, which is near enough to find a café and not where somebody lives. */
export const coarse = (p: Point): Point => ({ lat: Math.round(p.lat * 1000) / 1000, lon: Math.round(p.lon * 1000) / 1000 });

export function places(get: typeof fetch, now: () => number = Date.now, rest = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))) {
  const kept = new Map<string, unknown>();
  let free = 0;
  async function ask(url: string): Promise<unknown> {
    if (kept.has(url)) return kept.get(url);
    const start = Math.max(now(), free);
    free = start + GAP_MS;
    if (start > now()) await rest(start - now());
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT_MS);
    try {
      const response = await get(url, { headers: WHO, signal: stop.signal });
      if (!response.ok) throw new Error(response.status === 429 ? 'The map has been asked too often. Try again in a minute.' : 'The map could not be reached.');
      const found: unknown = await response.json();
      if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
      kept.set(url, found);
      return found;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('The map')) throw error;
      throw new Error('The map could not be reached.');
    } finally {
      clearTimeout(timer);
    }
  }
  const search = (words: string, near: Point | null, most: number) => ask(`${PHOTON}/api/?${new URLSearchParams({ q: words.slice(0, 200), limit: String(most), ...(near ? { lat: String(near.lat), lon: String(near.lon), zoom: '14' } : {}) })}`);

  async function find(what: string, near: Point | null): Promise<Item[]> {
    const from = near && coarse(near);
    const tag = tagOf(what);
    if (tag && from) {
      for (const radius of NEAR) {
        const items = placesOf(await ask(`${PHOTON}/reverse?${new URLSearchParams({ lat: String(from.lat), lon: String(from.lon), radius: String(radius), limit: String(FOUND * 2), osm_tag: tag })}`), from);
        if (items.length) return items.slice(0, FOUND);
      }
      return [];
    }
    return placesOf(await search(what, from, FOUND), from).slice(0, FOUND);
  }
  return {
    find,
    /** The one place meant by a name. */
    one: async (words: string, near: Point | null = null): Promise<Item | null> => placesOf(await search(words, near && coarse(near), 1), null)[0] ?? null,
    async way(from: Point, to: Point, by: By): Promise<NonNullable<Card['route']> | null> {
      const spot = (p: Point) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
      const said = (await ask(`${ROUTES}/routed-${WAYS[by]}/route/v1/driving/${spot(from)};${spot(to)}?overview=simplified&geometries=polyline`)) as { routes?: { geometry?: unknown; distance?: unknown; duration?: unknown }[] };
      const route = said.routes?.[0];
      return typeof route?.geometry === 'string' ? (card({ kind: 'place', app: 'map', items: [{ title: 'x', ids: {} }], route: { line: route.geometry, metres: route.distance, seconds: route.duration, by } })?.route ?? null) : null;
    },
  };
}
export type Places = ReturnType<typeof places>;
