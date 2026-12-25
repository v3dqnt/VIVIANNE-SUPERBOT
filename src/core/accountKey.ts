import type { Call } from './threads';

/** Whose the key on this phone is, the account's version of it, and what the account has not heard yet. */
export type KeyNote = { owner: string | null; rev: number; todo: '' | 'send' | 'remove' };
export const NO_NOTE: KeyNote = { owner: null, rev: 0, todo: '' };

export function readNote(text: string | null, has: boolean): KeyNote {
  try {
    const { owner, rev, todo } = JSON.parse(text ?? '') as Partial<KeyNote>;
    if (typeof rev === 'number') return { owner: typeof owner === 'string' ? owner : null, rev, todo: todo === 'send' || todo === 'remove' ? todo : '' };
  } catch {
    // Nothing was noted yet.
  }
  return { ...NO_NOTE, todo: has ? 'send' : '' };
}

/** Somebody signed in. What was typed before anybody had becomes theirs; another person's key does not. */
export function entered(note: KeyNote, key: string | null, user: string): { note: KeyNote; key: string | null } {
  if (note.owner === user) return { note, key };
  if (note.owner) return { note: { ...NO_NOTE, owner: user }, key: null };
  return { note: { owner: user, rev: 0, todo: key ? 'send' : '' }, key };
}

/** Tells the account what changed here, or takes what changed there. `null`: nothing did. */
export async function syncKey(call: Call, note: KeyNote, key: string | null): Promise<{ note: KeyNote; key: string | null } | null> {
  const path = '/v1/keys/sarvam';
  if (note.todo) {
    const { rev } = await (note.todo === 'send' && key ? call<{ rev: number }>('PUT', path, { key }) : call<{ rev: number }>('DELETE', path));
    return { note: { ...note, rev, todo: '' }, key: note.todo === 'send' ? key : null };
  }
  const there = await call<{ rev: number; key?: string | null }>('GET', `${path}?have=${note.rev}`);
  return there.rev === note.rev ? null : { note: { ...note, rev: there.rev }, key: there.key ?? null };
}
