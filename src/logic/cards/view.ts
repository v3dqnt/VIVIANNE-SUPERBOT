/**
 * A card for what has no adapter of its own (`docs/views.md`): from the shape of the data, or from paths the model names.
 * Every value is read here from the result; the model never writes one.
 */
import { type Block, type Card, card, clean, fields, type Item, MOST_COLUMNS, MOST_ITEMS, MOST_ROWS, MOST_VALUES, TYPES, type Value } from './card';
import { appOf } from './kinds';
import { parse, say, when } from './read';

type Fields = Record<string, unknown>;
export type Mapping = { list: string; title: string; values: { label: string; path: string; type?: Value['type'] }[] };

const DEEP = 6;
const MOST_PATH = 8;
const TITLES = ['title', 'name', 'subject', 'summary', 'label', 'displayName', 'full_name', 'headline'];
/** Names for the machine, which mean nothing to a person. */
const HIDDEN = /(^|_)(id|ids|etag|token|secret|key|kind|type|object|html|raw)$|[a-z](Id|Token|Key)$/;
const DATED = /(date|time|_at$|At$|created|updated|start|end|due|deadline|when)/i;
const PERSON = /(from|sender|author|owner|assignee|organizer|creator|user|by)$/i;

/** Only what is the object's own, so that no path reaches what every object has. */
function read(value: unknown, path: string): unknown {
  const keys = path.split('.').filter(Boolean);
  if (keys.length > MOST_PATH) return undefined;
  let here = value;
  for (const key of keys) {
    if (!here || typeof here !== 'object' || !Object.prototype.hasOwnProperty.call(here, key)) return undefined;
    here = (here as Fields)[key];
  }
  return here;
}

/** A moment of this century, or nothing: a number is a date only when its name and its size both say so. */
function moment(value: unknown): number | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value);
  if (!/^\d{4}-\d{2}-\d{2}|^\d{10}(\.\d+)?$|^\d{13}$/.test(text)) return undefined;
  const at = when(text)?.at;
  return at !== undefined && at > Date.UTC(2000, 0) && at < Date.UTC(2100, 0) ? at : undefined;
}

function typed(label: string, key: string, raw: unknown, holder: Fields, wanted?: Value['type']): Value | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  const text = clean(say(raw)).trim();
  if (!text) return null;
  const made = (type: Value['type'], value: string | number = text): Value => ({ label, type, value });
  const figure = typeof raw === 'number' || /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
  const at = wanted === 'date' || (!wanted && DATED.test(key)) ? moment(typeof raw === 'object' ? text : raw) : undefined;
  if (at !== undefined) return made('date', at);
  if (/^https:\/\//.test(text)) return made('link');
  const currency = say(holder.currency ?? holder.currency_code ?? fields(raw)?.currency).toUpperCase();
  if (figure !== undefined && (wanted === 'money' || (!wanted && /amount|price|total|balance|cost|fee/i.test(key) && currency)))
    return { ...made('money', figure), ...(/^[A-Z]{3}$/.test(currency) ? { currency } : {}) };
  if (figure !== undefined && figure >= 0 && figure <= 100 && (wanted === 'progress' || (!wanted && /progress|percent/i.test(key)))) return made('progress', figure);
  if (figure !== undefined && wanted !== 'text') return made('number', figure);
  if (wanted === 'status' || (!wanted && /(status|state|stage)$/i.test(key))) return made('status', text.slice(0, 40));
  if (wanted === 'person' || (!wanted && (PERSON.test(key) || /^\S+@\S+\.\S+$/.test(text)))) return made('person');
  return made('text');
}

/** How a value is written where there is no look of its own for it. */
export function written({ type, value, currency }: Value): string {
  if (type === 'date') return new Date(value as number).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (type === 'money') return `${currency ? `${currency} ` : ''}${(value as number).toLocaleString('en-US')}`;
  if (type === 'progress') return `${value}%`;
  return typeof value === 'number' ? value.toLocaleString('en-US') : value;
}

const labelled = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/** One object as a thing with a name and typed values. */
function thing(row: Fields, titleAt: string | undefined, wanted: Mapping['values'] | undefined, fallback = ''): Item | null {
  const named = titleAt ?? TITLES.find((k) => say(read(row, k)).trim());
  const title = clean(say(named ? read(row, named) : '')).trim() || fallback;
  const picks: Mapping['values'] = wanted ?? Object.keys(row).filter((k) => k !== named && !HIDDEN.test(k)).map((k) => ({ label: labelled(k), path: k }));
  const values = picks
    .map((p) => typed(p.label, p.path.split('.').at(-1)!, read(row, p.path), row, p.type))
    .filter((v): v is Value => v !== null && String(v.value).length <= 200)
    .slice(0, MOST_VALUES);
  if (!title) return null;
  const url = values.find((v) => v.type === 'link')?.value as string | undefined;
  const lat = read(row, 'lat') ?? read(row, 'latitude');
  const lon = read(row, 'lon') ?? read(row, 'lng') ?? read(row, 'longitude');
  return {
    title, values, ids: {}, url,
    at: values.find((v) => v.type === 'date')?.value as number | undefined,
    facts: values.filter((v) => v.type !== 'link').slice(0, 5).map((v) => `${v.label}: ${written(v)}`.slice(0, 60)),
    ...(typeof lat === 'number' && typeof lon === 'number' ? { lat, lon } : {}),
    picture: ['thumbnail', 'thumbnail_url', 'image', 'picture'].map((k) => say(read(row, k))).find((v) => v.startsWith('https://')),
  };
}

const rows = (value: unknown): value is Fields[] => Array.isArray(value) && value.length > 0 && value.every((x) => fields(x));

/** The outermost list of objects. */
function listIn(root: unknown): Fields[] | null {
  let level: unknown[] = [root];
  for (let depth = 0; depth < DEEP && level.length; depth++) {
    const found = level.filter(rows).sort((a, b) => b.length - a.length)[0];
    if (found) return found;
    level = level.flatMap((v) => (v && typeof v === 'object' ? Object.values(v) : [])).slice(0, 4000);
  }
  return null;
}

function cardOf(slug: string, block: Block, items: (Item | null)[], cut: boolean): Card | null {
  const found = items.filter((i) => i !== null);
  return card({ kind: 'record', app: appOf(slug), block, items: found, cut });
}

function listCard(slug: string, list: Fields[], title?: string, wanted?: Mapping['values']): Card | null {
  const items = list.slice(0, MOST_ITEMS).map((row) => thing(row, title, wanted));
  const some = items.filter((i) => i !== null);
  if (!some.length) return null;
  const all = (test: (i: Item) => unknown) => some.every(test);
  const block: Block = all((i) => i.lat !== undefined) ? 'map' : all((i) => i.picture) ? 'media' : all((i) => i.at !== undefined && i.values!.length === 1) ? 'timeline' : 'list';
  return cardOf(slug, block, some, list.length > MOST_ITEMS);
}

export function fromShape(slug: string, result: string): Card | null {
  const root = parse(result);
  if (!root) return null;
  const list = listIn(root);
  if (list) {
    const keys = Object.keys(list[0]!).filter((k) => !HIDDEN.test(k));
    const plain = list.every((r) => keys.every((k) => r[k] === null || typeof r[k] !== 'object'));
    // Many alike with several plain columns and no name of their own read best as a table.
    if (list.length > 1 && keys.length >= 3 && plain && !TITLES.some((k) => keys.includes(k))) {
      const cols = keys.slice(0, MOST_COLUMNS);
      const body = list.slice(0, MOST_ROWS - 1).map((r) => cols.map((k) => say(r[k])));
      return card({ kind: 'table', app: appOf(slug), block: 'table', items: [], rows: [cols.map(labelled), ...body], cut: list.length > body.length || keys.length > cols.length });
    }
    return listCard(slug, list);
  }
  // One thing: what holds it in envelopes is stepped through.
  let one = fields(root);
  for (let depth = 0; one && depth < DEEP; depth++) {
    const inner = Object.entries(one).filter(([k]) => !HIDDEN.test(k));
    const only = inner.filter(([, v]) => fields(v));
    if (only.length !== 1 || inner.some(([k, v]) => TITLES.includes(k) && typeof v === 'string')) break;
    one = fields(only[0]![1]);
  }
  const made = one && thing(one, undefined, undefined, labelled(appOf(slug)));
  if (!made || made.values!.length < 2) return null;
  return cardOf(slug, made.values!.every((v) => v.type === 'number' || v.type === 'money' || v.type === 'progress') ? 'metrics' : 'details', [made], false);
}

export function fromPaths(slug: string, result: string, how: Mapping): Card | null {
  const root = parse(result);
  const at = how.list ? read(root, how.list) : root;
  if (rows(at)) return listCard(slug, at, how.title, how.values);
  const one = fields(at);
  const made = one && say(read(one, how.title)) ? thing(one, how.title, how.values) : null;
  return made && cardOf(slug, 'details', [made], false);
}

/** What the model asked for, as far as it is paths and labels. */
export function mapping(args: Fields): Mapping | null {
  const path = (v: unknown) => (typeof v === 'string' && v.length <= 200 ? v.trim() : '');
  const title = path(args.title);
  if (!title) return null;
  const values = (Array.isArray(args.values) ? args.values : []).slice(0, MOST_VALUES).flatMap((one) => {
    const v = fields(one);
    const [label, at] = [path(v?.label), path(v?.path)];
    const type = TYPES.find((t) => t === v?.type);
    return label && at ? [{ label, path: at, ...(type ? { type } : {}) }] : [];
  });
  return { list: path(args.list), title, values };
}
