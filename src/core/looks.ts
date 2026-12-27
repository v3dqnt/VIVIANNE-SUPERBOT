/** What a watch looked at, compared by the items in it: a new mail is a new id, however long the list is. */
import { hashStr } from '../bot/rust';
import { SOONEST_MINUTES } from '../bot/watch';
import type { Match, Seen, Watch } from './world';

type Item = Record<string, unknown>;
const IDS = ['id', 'messageId', 'message_id', 'uid', 'ts', 'sha', 'node_id', 'number', 'threadId'];
const CHANGED = ['updated_at', 'updatedAt', 'updated'];
const SENDER = ['from', 'sender', 'author', 'user', 'actor', 'creator', 'organizer'];
const REPO = ['repository', 'repo', 'full_name', 'repository_url', 'html_url', 'url'];
const MOST_SEEN = 1000;
const SHOWN = 8 * 1024;

const plain = (value: unknown): value is string | number => (typeof value === 'string' && value !== '') || typeof value === 'number';
const idOf = (item: Item) => IDS.map((key) => item[key]).find(plain);
/** An id, and when the item says it was changed, that too. */
const keyOf = (item: Item) => `${idOf(item)}${CHANGED.map((key) => item[key]).find(plain) ?? ''}`;

/** The longest list of things with ids in a result; `[]` for an empty list, `null` when there is no list to go by. */
export function itemsOf(result: string): Item[] | null {
  let best: Item[] | null = null;
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      const all = value.every((x) => x && typeof x === 'object' && idOf(x as Item) !== undefined);
      if (all && (!best || value.length > best.length)) best = value as Item[];
    }
    if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  try {
    walk(JSON.parse(result));
  } catch {
    return null;
  }
  return best;
}

const holds = (item: Item, keys: string[], wanted: string) => keys.some((key) => JSON.stringify(item[key] ?? '').toLowerCase().includes(wanted));

/** The filters the person gave, checked here and not left to a model. */
export function fits(item: Item, match: Match): boolean {
  const from = match.from?.toLowerCase();
  const repo = match.repo?.toLowerCase();
  const words = match.words?.toLowerCase().split(',').map((w) => w.trim()).filter(Boolean);
  if (from && !holds(item, SENDER, from)) return false;
  if (repo && !holds(item, REPO, repo)) return false;
  return !words?.length || words.some((word) => JSON.stringify(item).toLowerCase().includes(word));
}

const cut = (text: string) => text.slice(0, SHOWN);

export function seenIn(result: string, had?: Seen): Seen {
  const keys = itemsOf(result)?.map(keyOf) ?? [];
  const ids = [...new Set([...keys, ...(had?.ids ?? [])])].slice(0, MOST_SEEN);
  return { ids, hash: String(hashStr(new TextEncoder().encode(result))), text: cut(result) };
}

/** What is new since `had` and passes the filters; `null` if nothing is. The first look is only the baseline. */
export function newIn(result: string, had: Seen | undefined, match?: Match): { before: string; after: string } | null {
  if (!had) return null;
  const items = itemsOf(result);
  if (items) {
    const fresh = items.filter((item) => !had.ids.includes(keyOf(item)) && (!match || fits(item, match)));
    return fresh.length ? { before: 'These were not there before.', after: cut(JSON.stringify(fresh)) } : null;
  }
  const now = seenIn(result).hash;
  if (now === had.hash || (match?.words && !fits({ result }, { words: match.words }))) return null;
  return { before: had.text, after: cut(result) };
}

/** A look that failed is tried again soon, whatever was asked for. */
export const isDue = (watch: Watch, now: number) =>
  now - (watch.checkedAt ?? 0) >= (watch.state === 'failing' ? SOONEST_MINUTES : Math.max(watch.every_minutes, SOONEST_MINUTES)) * 60_000;
