import { assistant } from './assistant';
import { fakeDeps, fakeDisk } from './fakes';
import type { Deed, MemoryClient } from './memory';
import { blame, commit, commits, MOST_COMMITS, type Commit } from '../logic/history';

const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;

function fakeMemory(reply: (deed: Deed) => object | null) {
  const wrote: Deed[] = [];
  const client = {
    flush: async () => {}, waiting: () => 0, trouble: () => null, beside: async () => null, recall: async () => ({ text: 'Nothing found.' }),
    write: async (_part: string, deeds: Deed[]) => {
      wrote.push(...deeds);
      const replies = deeds.map(reply);
      return replies.every((r) => r === null) ? null : replies;
    },
  } as unknown as MemoryClient;
  return { client, wrote };
}

const one = (id: string, about: string, text: string, fact?: string): Commit => ({ id, at: 0, kind: 'remember', about, text, why: 'x', thread: 't', ...(fact ? { fact } : {}) });

test('blame finds the changes by words or by id, newest first, and only so many are kept', () => {
  const history = [one('a', 'Priya', 'Priya lives in Delhi', 'f1'), one('b', 'Rahul', 'Rahul is a doctor'), one('c', 'Priya', 'Priya lives in Pune', 'f2')];
  expect(blame(history, { about: 'priya lives' }).map((c) => c.id)).toEqual(['c', 'a']);
  expect(blame(history, { id: 'f1' }).map((c) => c.id)).toEqual(['a']);
  expect(blame(history, { id: 'b' }).map((c) => c.id)).toEqual(['b']);
  expect(blame(history, {}).map((c) => c.id)).toEqual(['c', 'b', 'a']);
  let many: Commit[] = [];
  for (let i = 0; i < MOST_COMMITS + 5; i++) many = commit(many, one(String(i), 'x', 'y'));
  expect(many).toHaveLength(MOST_COMMITS);
  expect(many[0]!.id).toBe('5');
});

test('what was kept is read back safely', () => {
  expect(commits([one('a', 'P', 'p'), { id: 'b', kind: 'merge' }, null, 'x', { ...one('c', 'Q', 'q'), fact: 7 }])).toEqual([one('a', 'P', 'p'), one('c', 'Q', 'q')]);
  expect(commits('nonsense')).toEqual([]);
});

test('each change to memory is a commit with their line, and memory_history says why it believes something', async () => {
  const memory = fakeMemory((deed) => (deed.do === 'remember' ? { text: 'Saved.', id: 'f9' } : deed.do === 'note' ? null : { text: 'Done.' }));
  const disk = fakeDisk();
  const { deps, asked } = fakeDeps(
    [
      { calls: [['remember', { text: 'Priya lives in Pune', about: 'Priya', slot: 'lives_in', value: 'Pune' }]] }, 'Noted.',
      { calls: [['forget', { id: 'f9' }]] }, 'Forgotten.',
      { calls: [['memory_history', { about: 'priya' }]] }, 'You told me on the 25th, then took it back.',
    ],
    { memory: () => memory.client, disk },
  );
  const bot = await assistant(deps);
  await bot.adopt('u1');
  await bot.send({ text: 'My sister Priya moved to Pune' });
  await bot.send({ text: 'Forget where Priya lives' });
  expect(bot.world().history).toMatchObject([
    { kind: 'remember', about: 'Priya', text: 'Priya lives in Pune', fact: 'f9', why: 'My sister Priya moved to Pune' },
    { kind: 'forget', about: 'Priya', text: 'Priya lives in Pune', fact: 'f9', why: 'Forget where Priya lives' },
  ]);
  await bot.send({ text: 'Why do you think Priya lives in Pune?' });
  const told = asked[5]!.talk.at(-1)!.content!;
  expect(told.indexOf('forgot')).toBeLessThan(told.indexOf('remembered'));
  expect(told).toContain('They said: "My sister Priya moved to Pune"');
  expect(last(bot).steps).toEqual([{ text: 'Looked at why it knows: priya', failed: false }]);
  await bot.save();
  expect((await assistant(deps)).world().history).toHaveLength(2);
});

test('a change that waits for a connection is a commit too, and one the service refused is not', async () => {
  let reply: object | null = null;
  const memory = fakeMemory(() => reply);
  const { deps } = fakeDeps([{ calls: [['remember', { text: 'I like tea', about: 'me' }]] }, 'Kept.', { calls: [['remember', { text: 'I like rain', about: 'me' }]] }, 'No.'], { memory: () => memory.client });
  const bot = await assistant(deps);
  await bot.adopt('u1');
  await bot.send({ text: 'I like tea' });
  expect(bot.world().history).toMatchObject([{ kind: 'remember', text: 'I like tea', why: 'I like tea' }]);
  expect(bot.world().history[0]!.fact).toBeUndefined();
  reply = { text: 'Not filed.', failed: true };
  await bot.send({ text: 'I like rain' });
  expect(bot.world().history).toHaveLength(1);
});
