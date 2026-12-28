import { assistant } from './assistant';
import { fakeDeps, fakeDisk, type Step } from './fakes';
import type { Deed, MemoryClient } from './memory';
import { blame, BY_HAND, commit, commits, linesOf, MOST_COMMITS, nameOfWhatIf, taken, told, whatIfs, type Commit } from '../logic/history';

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

test('in a what-if, what is said stays in its conversation, and keeping it puts it into memory with their lines', async () => {
  const memory = fakeMemory((deed) => (deed.do === 'remember' ? { text: 'Saved.', id: `f-${String(deed.args.text).length}` } : deed.do === 'note' ? null : { text: 'Done.' }));
  const script: Step[] = [
    { calls: [['what_if_start', { name: 'moving to Pune' }], ['what_if_start', { name: 'again' }]] }, 'Let us try it.',
    { calls: [['remember', { text: 'I live in Pune', about: 'me' }]] }, 'Then your commute is 20 minutes.',
    'In Pune you would be near Priya.',
  ];
  const { deps, asked } = fakeDeps(script, { memory: () => memory.client });
  const bot = await assistant(deps);
  await bot.adopt('u1');
  await bot.send({ text: 'What if I moved to Pune?' });
  expect(last(bot).steps).toEqual([{ text: 'What if: moving to Pune', failed: false }, { text: 'What if: again', failed: true }]);
  await bot.send({ text: 'Say I live in Pune now' });
  expect(memory.wrote.filter((d) => d.do === 'remember' || d.do === 'note' || d.do === 'learn')).toEqual([]);
  const [open] = bot.world().whatIfs;
  expect(open).toMatchObject({ name: 'moving to Pune', guesses: [{ text: 'I live in Pune', about: 'me', lines: ['What if I moved to Pune?', 'Say I live in Pune now'] }] });
  await bot.send({ text: 'Who is near?' });
  const system = asked.at(-1)!.talk[0]!.content!;
  expect(system).toContain('A what-if is open in this conversation: "moving to Pune"');
  expect(system).toContain(`- ${open!.guesses[0]!.id} (about me): I live in Pune`);
  // Another conversation is not told what was tried out.
  bot.newChat();
  script.push('Hello.');
  await bot.send({ text: 'Hi' });
  expect(asked.at(-1)!.talk[0]!.content).not.toContain('I live in Pune');
  expect(asked.at(-1)!.talk[0]!.content).toContain('- what-if, open in its own conversation: moving to Pune, 1 tried out');
  // Kept from the screen: written the usual way, judged by the lines it came from.
  expect(await bot.endWhatIf(open!.id, true)).toBe('Kept: 1 of 1 went into memory.');
  expect(memory.wrote.at(-1)).toEqual({ do: 'remember', args: { text: 'I live in Pune', about: 'me' }, heard: { lines: ['What if I moved to Pune?', 'Say I live in Pune now'], answered: [] } });
  expect(bot.world().whatIfs).toEqual([]);
  expect(bot.world().history.at(-1)).toMatchObject({ kind: 'remember', text: 'I live in Pune', fact: 'f-14', why: 'Say I live in Pune now', thread: open!.thread });
  expect(bot.world().log[0]).toMatchObject({ title: 'Kept the what-if: moving to Pune', detail: '1 of 1 went into memory.', thread: open!.thread });
  expect(bot.world().threads.find((t) => t.id === open!.thread)!.messages.at(-1)!.text).toBe('Kept: 1 of 1 went into memory.');
  await expect(bot.endWhatIf(open!.id, true)).rejects.toThrow('not open any more');
});

test('a what-if let go of in words leaves memory as it was, and one of its things can be taken out first', async () => {
  const memory = fakeMemory(() => null);
  const script: Step[] = [
    { calls: [['what_if_start', { name: 'taking the Bangalore job' }], ['remember', { text: 'I work in Bangalore' }], ['remember', { text: 'I rent in Indiranagar' }]] }, 'Ok.',
  ];
  const { deps } = fakeDeps(script, { memory: () => memory.client });
  const bot = await assistant(deps);
  await bot.adopt('u1');
  await bot.send({ text: 'Suppose I take the Bangalore job' });
  const [first] = bot.world().whatIfs[0]!.guesses;
  script.push({ calls: [['forget', { id: first!.id }]] }, 'Taken out.', { calls: [['what_if_end', { keep: false }], ['what_if_end', { keep: true }]] }, 'Let go.');
  await bot.send({ text: 'Not that part' });
  expect(bot.world().whatIfs[0]!.guesses.map((g) => g.text)).toEqual(['I rent in Indiranagar']);
  await bot.send({ text: 'Forget the whole idea' });
  expect(last(bot).steps).toEqual([{ text: 'Let go of the what-if: taking the Bangalore job', failed: false }, { text: 'What if', failed: true }]);
  expect(memory.wrote.filter((d) => d.do === 'remember' || d.do === 'forget')).toEqual([]);
  expect(bot.world().whatIfs).toEqual([]);
  expect(bot.world().log[0]).toMatchObject({ title: 'Let go of the what-if: taking the Bangalore job', detail: 'Nothing of it went into memory.' });
});

test('what is taken back on the Memory screen is in the history too, as done by them', async () => {
  const memory = fakeMemory(() => ({ text: 'Done.' }));
  const erased: string[] = [];
  (memory.client as unknown as { erase: (p: string) => Promise<void> }).erase = async (p) => void erased.push(p);
  const { deps, asked } = fakeDeps([{ calls: [['memory_history', {}]] }, 'You took it back yourself.'], { memory: () => memory.client });
  const bot = await assistant(deps);
  await bot.adopt('u1');
  expect(await bot.forget('life', { id: 'f1', same: ['f2'], about: 'Priya', text: 'Priya lives in Delhi' })).toBe('done');
  expect(memory.wrote).toEqual([{ do: 'forget', args: { id: 'f1' } }, { do: 'forget', args: { id: 'f2' } }]);
  await bot.erase('code');
  expect(erased).toEqual(['code']);
  expect(bot.world().history).toMatchObject([
    { kind: 'forget', about: 'Priya', text: 'Priya lives in Delhi', fact: 'f1', why: BY_HAND, thread: '' },
    { kind: 'forget', text: 'Everything about your projects', why: BY_HAND },
  ]);
  expect(bot.world().log.map((e) => e.title)).toEqual(['Forgot: Everything about your projects', 'Forgot: Priya lives in Delhi']);
  await bot.send({ text: 'Why did you forget Priya?' });
  expect(asked[1]!.talk.at(-1)!.content).toContain('Priya lives in Delhi. They did it themselves on the Memory screen.');
  memory.client.write = async () => [{ text: 'No such fact.', failed: true }];
  await expect(bot.forget('life', { id: 'x', about: '', text: 'x' })).rejects.toThrow('No such fact.');
  expect(bot.world().history).toHaveLength(2);
});

test('what-ifs are read back safely, and a fact taken back is known as such', () => {
  const good = { id: 'a', thread: 't', at: 1, name: 'moving', guesses: [{ id: 'g', at: 1, about: '', text: 'x', lines: ['l', 7] }, { id: 'h' }] };
  expect(whatIfs([good, { id: 'b', thread: 't', at: 1, name: '  ', guesses: [] }, null, 'x'])).toEqual([{ ...good, guesses: [{ id: 'g', at: 1, about: '', text: 'x', lines: ['l'] }] }]);
  expect(whatIfs({})).toEqual([]);
  expect(nameOfWhatIf(`  moving\n to ${'x'.repeat(100)}`)).toHaveLength(80);
  expect(linesOf(['a', ' ', 'b', 'c', 'd', 'e', 'f   g'])).toEqual(['b', 'c', 'd', 'e', 'f g']);
  expect([...taken([one('a', 'P', 'p', 'f1'), { ...one('b', 'P', 'p', 'f1'), kind: 'forget' }])]).toEqual(['f1']);
  expect(told({ id: 'w', thread: 't', at: 0, name: 'n', guesses: [] })).toContain('- nothing yet');
});
