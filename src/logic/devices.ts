import type { Phones } from '../client/bot';
import type { Machine, Model, Seat } from './jobs';

/**
 * The devices of the account as the phone last heard of them, so that one that is off, or a look that failed, does not
 * make them vanish. A good answer from the service replaces the list whole: what it leaves out was removed. Only for
 * showing; what does work is always asked again.
 */
export type Session = { id: string; name: string; where: string; at: number; here: boolean };
export type Known = { machines?: Machine[]; phones?: Phones[]; sessions?: Session[] };

/** `data` is `null` until something is there; `failed`: the last look did not work; `old`: it is not from that look. */
export type Loaded<T> = { data: T | null; failed: boolean; old?: boolean };
export const NOTHING = { data: null, failed: false };

/** What a look brought, or that it failed. What was there stays, marked as old. */
export const answered = <T>(data: T | null | undefined) => (was: Loaded<T>): Loaded<T> => (data ? { data, failed: false } : { data: was.data, failed: true, old: !!was.data });
/** What the phone remembered. It never takes the place of what is already there. */
export const recalled = <T>(data: T | undefined) => (was: Loaded<T>): Loaded<T> => (was.data || !data ? was : { data, failed: was.failed, old: true });
/** Nothing that is not freshly heard of is called on. */
export const shown = (all: Loaded<Machine[]>): Loaded<Machine[]> => (all.old && all.data ? { ...all, data: all.data.map((m) => ({ ...m, live: false })) } : all);

type Fields = Record<string, unknown>;
const list = <T>(value: unknown, one: (v: Fields) => T | null): T[] => (Array.isArray(value) ? value.flatMap((v) => (v && typeof v === 'object' ? (one(v as Fields) ?? []) : [])) : []);
const text = (v: Fields, ...keys: string[]) => keys.every((k) => typeof v[k] === 'string');

const model = (v: Fields): Model | null => (text(v, 'id', 'name') ? { id: v.id as string, name: v.name as string, ...(v.children ? { children: list(v.children, model) } : {}) } : null);
const seat = (v: Fields): Seat | null => (text(v, 'id', 'name', 'kind') ? { id: v.id as string, name: v.name as string, kind: v.kind as string, models: list(v.models, model) } : null);
// Only what is shown: not its key, and never that it is on.
const machine = (v: Fields): Machine | null =>
  text(v, 'id', 'name') && typeof v.seen_at === 'number' ? { id: v.id as string, name: v.name as string, cloud: v.cloud === true, live: false, seen_at: v.seen_at, seats: list(v.seats, seat) } : null;
const phone = (v: Fields): Phones | null => (text(v, 'id', 'name') && typeof v.since === 'number' ? { id: v.id as string, name: v.name as string, since: v.since, here: v.here === true } : null);
const session = (v: Fields): Session | null =>
  text(v, 'id', 'name', 'where') && typeof v.at === 'number' ? { id: v.id as string, name: v.name as string, where: v.where as string, at: v.at, here: v.here === true } : null;

/** What was kept for this person, and nothing that was kept for another. */
export function readKnown(saved: string | null, user: string): Known {
  try {
    const v = JSON.parse(saved ?? 'null') as Fields | null;
    if (!v || v.owner !== user) return {};
    // What was never heard of stays unknown, which is not the same as none.
    return {
      ...(v.machines ? { machines: list(v.machines, machine) } : {}),
      ...(v.phones ? { phones: list(v.phones, phone) } : {}),
      ...(v.sessions ? { sessions: list(v.sessions, session) } : {}),
    };
  } catch {
    return {};
  }
}

type Files = { read(name: string): Promise<string | null>; write(name: string, text: string): Promise<void>; remove(name: string): Promise<void> };
const FILE = 'devices.json';

export function knownDevices(disk: Files, signedIn: () => string | null) {
  // One after another, so that forgetting at sign-out comes after whatever was being written.
  let line: Promise<unknown> = Promise.resolve();
  const next = (run: () => Promise<void>) => (line = line.catch(() => {}).then(run)) as Promise<void>;
  return {
    async read(user: string): Promise<Known> {
      const saved = await disk.read(FILE).catch(() => null);
      return signedIn() === user ? readKnown(saved, user) : {};
    },
    /** A look that comes back after they signed out, or after another did, changes nothing. */
    keep: (user: string, change: (had: Known) => Known) =>
      next(async () => {
        if (signedIn() !== user) return;
        const had = readKnown(await disk.read(FILE), user);
        // Read back the way it will be read, so that nothing but what is shown is ever written.
        const kept = readKnown(JSON.stringify({ ...change(had), owner: user }), user);
        if (signedIn() === user) await disk.write(FILE, JSON.stringify({ ...kept, owner: user }));
      }),
    forget: () => next(() => disk.remove(FILE)),
  };
}
