import type { Item } from './card';
import { first } from './read';

export type Point = { lat: number; lon: number };

/** What people call a kind of place, and what OpenStreetMap does. */
const TAGS: Record<string, string> = {
  cafe: 'amenity:cafe', coffee: 'amenity:cafe', 'coffee shop': 'amenity:cafe', restaurant: 'amenity:restaurant', food: 'amenity:restaurant', 'place to eat': 'amenity:restaurant', dinner: 'amenity:restaurant', lunch: 'amenity:restaurant',
  'fast food': 'amenity:fast_food', bar: 'amenity:bar', pub: 'amenity:pub', 'ice cream': 'amenity:ice_cream', bakery: 'shop:bakery', hospital: 'amenity:hospital', clinic: 'amenity:clinic', doctor: 'amenity:doctors', dentist: 'amenity:dentist',
  pharmacy: 'amenity:pharmacy', chemist: 'amenity:pharmacy', 'medical store': 'amenity:pharmacy', 'medical shop': 'amenity:pharmacy', atm: 'amenity:atm', bank: 'amenity:bank', 'petrol pump': 'amenity:fuel', 'petrol station': 'amenity:fuel', 'gas station': 'amenity:fuel', fuel: 'amenity:fuel',
  'charging station': 'amenity:charging_station', 'ev charger': 'amenity:charging_station', parking: 'amenity:parking', toilet: 'amenity:toilets', 'public toilet': 'amenity:toilets', police: 'amenity:police', 'police station': 'amenity:police', 'post office': 'amenity:post_office',
  school: 'amenity:school', college: 'amenity:college', university: 'amenity:university', library: 'amenity:library', cinema: 'amenity:cinema', 'movie theatre': 'amenity:cinema', theatre: 'amenity:theatre', 'place of worship': 'amenity:place_of_worship',
  hotel: 'tourism:hotel', hostel: 'tourism:hostel', 'guest house': 'tourism:guest_house', museum: 'tourism:museum', gallery: 'tourism:gallery', attraction: 'tourism:attraction', sight: 'tourism:attraction', 'tourist place': 'tourism:attraction', viewpoint: 'tourism:viewpoint', zoo: 'tourism:zoo',
  supermarket: 'shop:supermarket', grocery: 'shop:supermarket', 'grocery store': 'shop:supermarket', 'convenience store': 'shop:convenience', mall: 'shop:mall', 'shopping mall': 'shop:mall', 'book shop': 'shop:books', bookstore: 'shop:books', salon: 'shop:hairdresser', barber: 'shop:hairdresser',
  electronics: 'shop:electronics', 'electronics shop': 'shop:electronics', 'mobile shop': 'shop:mobile_phone', 'clothes shop': 'shop:clothes', park: 'leisure:park', garden: 'leisure:garden', gym: 'leisure:fitness_centre', playground: 'leisure:playground', stadium: 'leisure:stadium', 'swimming pool': 'leisure:swimming_pool',
  beach: 'natural:beach', airport: 'aeroway:aerodrome', 'railway station': 'railway:station', 'train station': 'railway:station', 'metro station': 'railway:station', 'bus stop': 'highway:bus_stop', 'bus station': 'amenity:bus_station',
};
/** The kind of place meant by "the nearest cafes near me", or nothing when it is a name. */
export function tagOf(what: string): string | null {
  const said = what.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, ' ').replace(/\b(the|a|an|any|some|good|best|great|nice|nearest|closest|nearby|near me|near|around|me|here|open|now)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return TAGS[said] ?? TAGS[said.replace(/ies$/, 'y')] ?? TAGS[said.replace(/s$/, '')] ?? TAGS[said.replace(/es$/, '')] ?? null;
}

const EARTH = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
export function metres(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const far = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9_950 ? 1 : 0)} km`);
export const long = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
};

/** Photon's answer as places, each once, the nearest first when it is known from where. */
export function placesOf(found: unknown, from: Point | null): Item[] {
  const all = (found as { features?: unknown[] } | null)?.features;
  const seen = new Set<string>();
  const items = (Array.isArray(all) ? all : []).flatMap((feature): (Item & Point)[] => {
    const { properties: p, geometry: g } = (feature ?? {}) as { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } };
    const [lon, lat] = Array.isArray(g?.coordinates) ? (g.coordinates as unknown[]) : [];
    const name = first(p, ['name', 'street', 'city']);
    if (!p || !name || typeof lat !== 'number' || typeof lon !== 'number') return [];
    const street = [first(p, ['street']), first(p, ['housenumber'])].filter(Boolean).join(' ');
    const where = [...new Set([street, first(p, ['locality', 'district']), first(p, ['city', 'county']), ...(from ? [] : [first(p, ['state']), first(p, ['country'])])])].filter((x) => x && x !== name).join(', ');
    // The same shop is often drawn twice, as a point and as its building.
    const key = `${name.toLowerCase()} ${lat.toFixed(3)} ${lon.toFixed(3)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const kind = first(p, ['osm_value']);
    const facts = [from && far(metres(from, { lat, lon })), kind && !['yes', 'house', 'unclassified', 'administrative'].includes(kind) && kind.replaceAll('_', ' ')].filter((x): x is string => !!x);
    return [{ title: name, place: where, lat, lon, facts, url: `https://www.openstreetmap.org/${{ N: 'node', W: 'way', R: 'relation' }[first(p, ['osm_type'])] ?? 'node'}/${first(p, ['osm_id'])}`, ids: {} }];
  });
  return from ? items.toSorted((a, b) => metres(from, a) - metres(from, b)) : items;
}

/** An encoded line as points. What is broken in it ends it. */
export function decode(line: string): [lon: number, lat: number][] {
  const out: [number, number][] = [];
  let [i, lat, lon] = [0, 0, 0];
  const next = () => {
    let [value, shift, byte] = [0, 0, 32];
    while (byte >= 32 && i < line.length) {
      byte = line.charCodeAt(i++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    }
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < line.length) {
    lat += next();
    if (i >= line.length) break;
    lon += next();
    if (Math.abs(lat) > 9e6 || Math.abs(lon) > 18e6) break;
    out.push([lon / 1e5, lat / 1e5]);
  }
  return out;
}

/** The corners of a map that holds all of them, with room around. */
export function around(points: [lon: number, lat: number][]): [west: number, south: number, east: number, north: number] {
  const [lons, lats] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [west, south, east, north] = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
  // About 300 metres at the least, so that one place is not shown from its doorstep.
  const room = Math.max(0.003, (north - south) * 0.12, (east - west) * 0.12);
  return [west - room, south - room, east + room, north + room];
}
