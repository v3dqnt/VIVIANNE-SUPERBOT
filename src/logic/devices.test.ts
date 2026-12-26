import { fakeDisk } from '../core/fakes';
import { answered, knownDevices, type Loaded, NOTHING, readKnown, recalled, shown } from './devices';
import type { Machine } from './jobs';

const seats = [{ id: 'harness', name: 'Agents', kind: 'agent', models: [{ id: 'claude', name: 'Claude', children: [{ id: 'o', name: 'Opus' }] }] }];
const pc: Machine = { id: 'm1', name: 'PC', cloud: false, live: true, seen_at: 5, seats };
const lap: Machine = { ...pc, id: 'm2', name: 'Laptop' };

async function phone(user: string | null = 'asha') {
  const disk = fakeDisk();
  const at = { user };
  const known = knownDevices(disk, () => at.user);
  if (user) await known.keep(user, () => ({ machines: [{ ...pc, key: 'secret' } as Machine, lap], phones: [{ id: 'p', name: 'Phone', since: 1, here: true }] }));
  return { disk, at, known };
}

test('after a restart with no connection, computers are there and off', async () => {
  const { disk, known } = await phone();
  const failed: Loaded<Machine[]> = answered<Machine[]>(null)(NOTHING);
  const now = shown(recalled((await known.read('asha')).machines)(failed));
  expect(now).toMatchObject({ failed: true, old: true, data: [{ name: 'PC', live: false, seats }, { name: 'Laptop', live: false }] });
  expect(disk.files.get('devices.json')).not.toContain('secret');
});

test('a good answer replaces the list, so one removed elsewhere is gone, and memory never overwrites it', async () => {
  const { known } = await phone();
  const fresh = answered([pc])(NOTHING);
  expect(recalled((await known.read('asha')).machines)(fresh)).toBe(fresh);
  await known.keep('asha', (had) => ({ ...had, machines: [pc] }));
  expect((await known.read('asha')).machines?.map((m) => m.id)).toEqual(['m1']);
  expect((await known.read('asha')).phones).toHaveLength(1);
});

test('a failed look keeps what was there, and calls none of it on', () => {
  const now = shown(answered<Machine[]>(null)(answered([pc])(NOTHING)));
  expect(now.data).toMatchObject([{ name: 'PC', live: false }]);
});

test('another account is shown nothing of the one before', async () => {
  const { at, known, disk } = await phone();
  at.user = 'ben';
  expect(await known.read('ben')).toEqual({});
  expect(await known.read('asha')).toEqual({});
  await known.keep('asha', (had) => had);
  await known.keep('ben', (had) => ({ ...had, phones: [] }));
  expect(disk.files.get('devices.json')).not.toContain('PC');
  expect(readKnown('not json', 'ben')).toEqual({});
});

test('a look that comes back after signing out brings nothing back', async () => {
  const { at, known, disk } = await phone();
  const late = known.keep('asha', (had) => ({ ...had, machines: [pc] }));
  at.user = null;
  await Promise.all([late, known.forget(), known.keep('asha', () => ({ machines: [pc] }))]);
  expect(disk.files.size).toBe(0);
});

test('what was removed stays removed when the next look fails', async () => {
  const { known } = await phone();
  await known.keep('asha', (had) => ({ ...had, machines: had.machines?.filter((m) => m.id !== 'm2') }));
  const after = recalled((await known.read('asha')).machines)(answered<Machine[]>(null)(NOTHING));
  expect(after.data?.map((m) => m.id)).toEqual(['m1']);
});
