import { entered, type KeyNote, NO_NOTE, readNote, syncKey } from './accountKey';
import type { Call } from './threads';

/** The service, as far as one person's key goes. */
function account() {
  const at = { rev: 0, key: null as string | null };
  const call = (async (method: string, path: string, body?: { key: string }) => {
    if (method === 'GET') return path.endsWith(`have=${at.rev}`) ? { rev: at.rev } : { ...at };
    Object.assign(at, { rev: at.rev + 1, key: method === 'PUT' ? body!.key : null });
    return { rev: at.rev };
  }) as Call;
  return { at, call };
}

test('a key typed on one phone is on the next, and taking it away there takes it away here', async () => {
  const { at, call } = account();
  // Typed before anybody signed in.
  const one = entered(readNote(null, true), 'k1', 'ada');
  const sent = (await syncKey(call, one.note, one.key))!;
  expect([at.key, sent.note]).toEqual(['k1', { owner: 'ada', rev: 1, todo: '' }]);
  expect(await syncKey(call, sent.note, 'k1')).toBeNull();

  const two = entered(NO_NOTE, null, 'ada');
  const got = (await syncKey(call, two.note, two.key))!;
  expect(got.key).toBe('k1');
  const removed = (await syncKey(call, { ...got.note, todo: 'remove' }, got.key))!;
  expect([at.key, removed.key]).toEqual([null, null]);
  expect((await syncKey(call, sent.note, 'k1'))!.key).toBeNull();
});

test('the next person on this phone neither gets the key of the one before, nor sends it to their account', async () => {
  const { at, call } = account();
  const adas: KeyNote = { owner: 'ada', rev: 4, todo: 'send' };
  const bob = entered(adas, 'adas key', 'bob');
  expect(bob).toEqual({ note: { owner: 'bob', rev: 0, todo: '' }, key: null });
  expect(await syncKey(call, bob.note, bob.key)).toBeNull();
  expect(at.key).toBeNull();
  expect(entered(adas, 'adas key', 'ada').key).toBe('adas key');
  expect(readNote('{"broken"', false)).toEqual(NO_NOTE);
});
