/** What an app gave, as something to look at. It stays on the phone. */
export const KINDS = ['mail', 'chat', 'event', 'pull', 'commit', 'issue', 'task', 'file', 'page', 'media', 'person', 'place', 'record', 'table'] as const;
export type Kind = (typeof KINDS)[number];

/** Names and numbers a button needs. No tool names and no text of the model's: `deeds.ts` makes the call from these. */
export type Ids = Record<string, string>;
export type Item = {
  title: string;
  from?: string;
  text?: string;
  /** `day`: only the day counts. */
  at?: number;
  until?: number;
  day?: boolean;
  /** Opens it in its own app. */
  url?: string;
  state?: string;
  /** Not read yet. */
  fresh?: boolean;
  done?: boolean;
  /** Short things worth knowing at a glance. */
  facts?: string[];
  place?: string;
  picture?: string;
  lat?: number;
  lon?: number;
  ids: Ids;
  /** What the person did to it from the card. */
  did?: string;
  /** Typed values of a view, as `view.ts` read them. */
  values?: Value[];
};
export const TYPES = ['text', 'number', 'money', 'date', 'person', 'status', 'progress', 'link'] as const;
/** `currency` only where the result said which. */
export type Value = { label: string; type: (typeof TYPES)[number]; value: string | number; currency?: string };
export const BLOCKS = ['list', 'details', 'table', 'metrics', 'timeline', 'media', 'map'] as const;
export type Block = (typeof BLOCKS)[number];
export type Card = {
  kind: Kind;
  /** The app's short name, for its mark: `gmail`. */
  app: string;
  items: Item[];
  rows?: string[][];
  /** The way between the places: an encoded line, how far and how long. */
  route?: { line: string; metres: number; seconds: number; by: string };
  block?: Block;
  /** Some were left out. */
  cut?: boolean;
  /** Which look made it, while the turn runs. Not kept. */
  from?: string;
};

export const MOST_ITEMS = 20;
const MOST_CARDS = 6;
export const MOST_ROWS = 30;
export const MOST_COLUMNS = 8;
export const MOST_VALUES = 6;
const LINE = 200;
const TEXT = 2_000;
/** Only from these are pictures fetched: one in a mail or a chat would tell its sender that it was looked at. */
const PICTURES = /^https:\/\/(?:i\.ytimg\.com|i\d*\.ytimg\.com|i\.scdn\.co)\//;

type Fields = Record<string, unknown>;
export const fields = (value: unknown): Fields | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null);

/** Letters that hide or turn text around are left out: these words come from strangers. */
export const clean = (value: string) => value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff\u00ad\u034f]/g, '');
const words = (value: unknown, most: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const text = clean(value).trim();
  return text ? (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text) : undefined;
};
const number = (value: unknown, most = Infinity) => (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= most ? value : undefined);
/** 8.64e15 is the last moment a `Date` can hold. */
const moment = (value: unknown) => number(value, 8.64e15);
const link = (value: unknown) => (typeof value === 'string' && value.length <= 2_000 && /^https:\/\/[^\s"'<>\\]+$/.test(value) ? value : undefined);

function typed(value: unknown): Value | null {
  const v = fields(value);
  const type = TYPES.find((t) => t === v?.type);
  const label = words(v?.label, 60);
  if (!v || !type || !label) return null;
  const said = typeof v.value === 'number' ? number(v.value) : type === 'link' ? link(v.value) : words(v.value, LINE);
  const currency = typeof v.currency === 'string' && /^[A-Z]{3}$/.test(v.currency) ? v.currency : undefined;
  return said === undefined ? null : { label, type, value: said, ...(currency ? { currency } : {}) };
}

function item(value: unknown): Item | null {
  const v = fields(value);
  const title = words(v?.title, LINE);
  if (!v || !title) return null;
  const made: Item = { title: title.replace(/\s+/g, ' '), ids: {} };
  for (const [key, id] of Object.entries(fields(v.ids) ?? {}).slice(0, 12)) if (typeof id === 'string' && id && id.length <= 600) made.ids[key] = id;
  const picture = link(v.picture);
  const facts = Array.isArray(v.facts) ? v.facts.map((f) => words(f, 60)).filter((f) => f !== undefined).slice(0, 5) : [];
  const more: Partial<Item> = {
    from: words(v.from, LINE), text: words(v.text, TEXT), at: moment(v.at), until: moment(v.until), url: link(v.url), state: words(v.state, 40), place: words(v.place, LINE),
    picture: picture && PICTURES.test(picture) ? picture : undefined, lat: number(v.lat, 90), lon: number(v.lon, 180), did: words(v.did, 60), facts: facts.length ? facts : undefined,
    values: Array.isArray(v.values) ? v.values.map(typed).filter((x) => x !== null).slice(0, MOST_VALUES) : undefined,
    day: v.day === true || undefined, fresh: v.fresh === true || undefined, done: v.done === true || undefined,
  };
  for (const [key, one] of Object.entries(more)) if (one !== undefined) (made as Fields)[key] = one;
  return made;
}

/** A card with nothing in it that does not belong there, or `null`. Used when one is made, and when one is read back. */
export function card(value: unknown): Card | null {
  const v = fields(value);
  if (!v || !KINDS.includes(v.kind as Kind) || typeof v.app !== 'string' || !/^[a-z0-9_]{1,40}$/.test(v.app)) return null;
  const items = (Array.isArray(v.items) ? v.items : []).slice(0, MOST_ITEMS).map(item).filter((i) => i !== null);
  const rows = (Array.isArray(v.rows) ? v.rows : []).slice(0, MOST_ROWS).filter(Array.isArray).map((r) => r.slice(0, MOST_COLUMNS).map((c) => words(typeof c === 'number' ? String(c) : c, 120) ?? ''));
  if (!items.length && !rows.length) return null;
  const r = fields(v.route);
  const route = r && typeof r.line === 'string' && r.line.length <= 20_000 && typeof r.by === 'string' && number(r.metres) !== undefined && number(r.seconds) !== undefined ? { line: r.line, metres: r.metres as number, seconds: r.seconds as number, by: r.by.slice(0, 20) } : undefined;
  const block = BLOCKS.find((b) => b === v.block);
  return { kind: v.kind as Kind, app: v.app, items, ...(rows.length ? { rows } : {}), ...(route ? { route } : {}), ...(block ? { block } : {}), ...(v.cut === true ? { cut: true } : {}) };
}

export const cards = (value: unknown): Card[] => (Array.isArray(value) ? value.map(card).filter((c) => c !== null).slice(0, MOST_CARDS) : []);

const flat = (text: string) => text.toLowerCase().replace(/[\s\u201c\u201d"'’]+/g, ' ').trim();
/** Whether a reply speaks of it, by its title, its number or who it is from. */
function named(reply: string, one: Item): boolean {
  const title = flat(one.title);
  if (title.length > 3 && reply.includes(title.slice(0, 60))) return true;
  if (one.ids.number && new RegExp(`(?:#|\\b)${one.ids.number}\\b`).test(reply)) return true;
  const who = flat((one.from ?? '').replace(/<.*/, ''));
  return who.length > 3 && reply.includes(who);
}

/**
 * What goes under a reply. Of the same look made twice the last counts, and what the reply speaks of comes
 * first. A list nobody made a look for is shown only when the reply speaks of something in it: most of those are only
 * steps on the way.
 */
export function settle(all: Card[], reply: string): Card[] {
  const said = flat(reply);
  const last = new Map<string, Card>();
  for (const one of all) {
    const key = one.from ?? `${one.app} ${one.kind}`;
    last.delete(key);
    last.set(key, one);
  }
  const out: Card[] = [];
  for (const { from: _, ...one } of last.values()) {
    const about = one.kind === 'place' ? [] : one.items.filter((i) => named(said, i));
    if (one.kind === 'record' && !about.length) continue;
    out.push(about.length ? { ...one, items: [...about, ...one.items.filter((i) => !about.includes(i))] } : one);
  }
  return out.slice(-MOST_CARDS);
}

/** How many are shown before the person asks for the rest: those the reply speaks of, or the first three. */
export function shown(one: Card, reply: string): number {
  if (one.kind === 'place') return Math.min(one.items.length, 4);
  const said = flat(reply);
  let n = 0;
  while (n < one.items.length && named(said, one.items[n]!)) n++;
  return Math.min(one.items.length, n || 3, 6);
}
