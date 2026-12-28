/** What a watch looked at, compared by the items in it: a new mail is a new id, however long the list is. */
import { hashStr } from '../bot/rust';
import { pageOf } from '../logic/cards/lean';
import { parse } from '../logic/cards/read';
import type { Seen, Watch } from './world';

type Item = Record<string, unknown>;
const IDS = ['id', 'messageId', 'message_id', 'uid', 'ts', 'sha', 'node_id', 'number', 'threadId'];
const CHANGED = ['updated_at', 'updatedAt', 'updated'];
const MOST_SEEN = 1000;
const DEEP = 6;
/** Of one long string in an item, and of all the news at once. */
const WORDS = 300;
export const SHOWN = 24 * 1024;

const plain = (value: unknown): value is string | number => (typeof value === 'string' && value !== '') || typeof value === 'number';
const idOf = (item: Item) => IDS.map((key) => item[key]).find(plain);
/** An id, and when the item says it was changed, that too. */
const keyOf = (item: Item) => `${idOf(item)}${CHANGED.map((key) => item[key]).find(plain) ?? ''}`;
const listed = (value: unknown): value is Item[] => Array.isArray(value) && value.length > 0 && value.every((x) => x && typeof x === 'object' && idOf(x as Item) !== undefined);

/** The outermost list of things with ids, so that what each one holds (its labels) is not taken for the list. */
export function itemsOf(result: string): Item[] | null {
  let level: unknown[] = [parse(result)];
  for (let depth = 0; depth < DEEP && level.length; depth++) {
    const lists = level.filter(listed).sort((a, b) => b.length - a.length);
    if (lists.length) return lists[0]!;
    level = level.flatMap((v) => (v && typeof v === 'object' ? Object.values(v) : []));
  }
  return null;
}

/** Every item keeps who and what it is: only its long parts are shortened. */
const short = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (typeof v === 'string' && v.length > WORDS ? `${v.slice(0, WORDS)}...` : v)).slice(0, SHOWN);

export function seenIn(result: string, had?: Seen): Seen {
  const keys = itemsOf(result)?.map(keyOf) ?? [];
  const ids = [...new Set([...keys, ...(had?.ids ?? [])])].slice(0, MOST_SEEN);
  return { ids, hash: String(hashStr(new TextEncoder().encode(result))), text: result.slice(0, SHOWN) };
}

/** What is new since `had`; `null` if nothing is. The first look is only the baseline. */
export function newIn(result: string, had: Seen | undefined): { before: string; after: string } | null {
  if (!had) return null;
  const items = itemsOf(result);
  if (items) {
    const fresh = items.filter((item) => !had.ids.includes(keyOf(item)));
    return fresh.length ? { before: 'These were not there before.', after: short(fresh) } : null;
  }
  // A list that was emptied holds nothing new.
  if (had.ids.length && /\[\s*\]/.test(result)) return null;
  return seenIn(result).hash === had.hash ? null : { before: had.text, after: result.slice(0, SHOWN) };
}

/** How many came, when that is as many as were asked for: there may be more. */
export function full(result: string, args: unknown): number | undefined {
  const page = pageOf((args ?? {}) as Item);
  const came = itemsOf(result)?.length ?? 0;
  return page && came >= page ? came : undefined;
}

/** Looks with nothing new after which one nobody asked to be called about is looked at less often. */
const QUIET = 24;
/**
 * Minutes until the next look, set here and not by the model. Each tick when they want a call; one that keeps failing
 * waits twice as long each time, to half an hour. `bot/watch.ts` keeps its own five minutes for the Rust crate.
 */
export function pace(watch: Watch): number {
  if (watch.state === 'failing') return Math.min(2 ** ((watch.fails ?? 1) - 1), 30);
  if (watch.call) return 1;
  return (watch.quiet ?? 0) >= QUIET ? 15 : 5;
}
export const isDue = (watch: Watch, now: number) => now - (watch.checkedAt ?? 0) >= pace(watch) * 60_000;
