import { assistant } from './assistant';
import { clockOf, type Deps } from './desk';
import { fakeDeps, fakeDisk, type Step } from './fakes';

const at = (hour: number, minute = 0, date = 25) => new Date(2026, 11, date, hour, minute).getTime();
const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;
const PROPOSAL = 'You snoozed the gym reminder twice today. Shall I move it to 7:30?';

/** A day with something in Activity and a reminder kept for them. The morning look is done already. */
async function start(script: Step[], { log = true, hour = 21, minute = 5, more = {} as Partial<Deps>, only = [] as object[] } = {}) {
  const world = {
    threads: [],
    morning: clockOf(at(12)).day,
    reminders: [{ id: 'r1', thread: '', at: at(7, 0, 26), text: 'Gym' }],
    log: [...only, ...(log ? [{ id: 'l1', at: at(7, 5), title: 'Gym', detail: 'Reminded you. You said later.', state: 'done' }, { id: 'l2', at: at(7, 35), title: 'Gym', detail: 'Reminded you. You said later.', state: 'done' }] : [])],
  };
  const fake = fakeDeps(script, { disk: fakeDisk(new Map([['world.json', JSON.stringify(world)]])), ...more });
  fake.clock.now = at(hour, minute);
  return { ...fake, bot: await assistant(fake.deps) };
}

test('in the evening it reads its rules and the day, and asks about one change, changing nothing', async () => {
  const { bot, asked, notes, clock } = await start([PROPOSAL]);
  await bot.tick();
  expect(asked).toHaveLength(1);
  const [system, trigger] = asked[0]!.talk.map((l) => String(l.content));
  expect(system).toContain('- reminder r1');
  expect(trigger).toContain('The day is ending for them');
  // What Activity holds is data, not their words.
  expect(trigger).toMatch(/<outside[^>]*>[\s\S]*07:05 Gym: Reminded you\. You said later\.[\s\S]*<\/outside>/);
  expect(last(bot).text).toBe(PROPOSAL);
  expect(notes).toMatchObject([{ body: PROPOSAL }]);
  expect(bot.world().questions).toMatchObject([{ kind: 'asked', text: PROPOSAL, id: last(bot).id }]);
  expect(bot.world().reminders).toMatchObject([{ id: 'r1', at: at(7, 0, 26) }]);
  expect(bot.world().review).toBe(clockOf(clock.now).day);
  expect(bot.world().log[0]).toMatchObject({ title: 'Looked back at the day', detail: 'Told you.' });
  clock.now = at(23, 30);
  await bot.tick();
  expect(asked).toHaveLength(1); // Once an evening.
});

test('late at night it thinks, but the question waits for the morning', async () => {
  const { bot, asked, notes, clock } = await start([PROPOSAL, 'NOTHING'], { hour: 23 });
  await bot.tick();
  expect(asked).toHaveLength(1);
  expect([notes, bot.world().questions]).toEqual([[], []]);
  expect(bot.world().held).toEqual([{ thread: '', text: PROPOSAL, ask: true }]);
  clock.now = at(8, 1, 26);
  await bot.tick();
  expect(notes).toMatchObject([{ body: PROPOSAL }]);
  expect(bot.world().questions).toMatchObject([{ kind: 'asked', text: PROPOSAL }]);
});

test('before the evening, with nothing in the day, or paused, it does not look back; with nothing to change it asks nothing', async () => {
  const early = await start([], { hour: 20, minute: 59 });
  await early.bot.tick();
  expect(early.asked).toHaveLength(0);
  const empty = await start([], { log: false });
  await empty.bot.tick();
  expect(empty.asked).toHaveLength(0);
  const paused = await start([]);
  paused.bot.pause(true);
  await paused.bot.tick();
  expect(paused.asked).toHaveLength(0);
  const fine = await start(['NOTHING']);
  await fine.bot.tick();
  expect(fine.asked).toHaveLength(1);
  expect([fine.notes, fine.bot.world().questions]).toEqual([[], []]);
  expect(fine.bot.world().log[0]).toMatchObject({ title: 'Looked back at the day', detail: 'Nothing worth telling.' });
});

test('their answer settles the question, and only then the change is made, with the usual tools', async () => {
  const { bot } = await start([PROPOSAL, { calls: [['stop_keeping', { id: 'r1' }], ['remind', { text: 'Gym', at: '2026-12-26T07:30' }]] }, 'Moved to 7:30.']);
  await bot.tick();
  await bot.send({ text: 'Yes, move it' });
  expect(bot.world().questions).toEqual([]);
  expect(bot.world().reminders).toMatchObject([{ text: 'Gym', at: at(7, 30, 26) }]);
  expect(last(bot).text).toBe('Moved to 7:30.');
});

test('with the switch off in Settings it does not look back in the evening', async () => {
  const { bot, asked } = await start([PROPOSAL], { more: { review: () => false } });
  await bot.tick();
  expect(asked).toHaveLength(0);
  expect(bot.world().review).toBe(0);
});

test('they can ask for the look back now, at any hour, and hear what came of it', async () => {
  const { bot, asked, clock } = await start([PROPOSAL, 'NOTHING'], { hour: 12, more: { review: () => false } });
  expect(await bot.lookBack()).toBe('asked');
  expect(asked).toHaveLength(1);
  expect(asked[0]!.talk[1]!.content).toContain('The day is ending for them');
  expect(bot.world().questions).toMatchObject([{ kind: 'asked', text: PROPOSAL }]);
  expect(bot.world().review).toBe(clockOf(clock.now).day);
  // Asked for again the same day, it looks again.
  expect(await bot.lookBack()).toBe('quiet');
  expect(asked).toHaveLength(2);
  expect(asked[1]!.talk[1]!.content).not.toContain('Looked back at the day');
});

test('a look back asked for says why it could not, and what it looked back at excludes its own looks', async () => {
  const empty = await start([], { hour: 12, log: false, only: [{ id: 'r', at: at(11), title: 'Looked back at the day', detail: 'Told you.', state: 'done' }] });
  expect(await empty.bot.lookBack()).toBe('nothing');
  const paused = await start([], { hour: 12 });
  paused.bot.pause(true);
  expect(await paused.bot.lookBack()).toBe('paused');
  const keyless = await start([], { hour: 12, more: { sarvam: () => null } });
  expect(await keyless.bot.lookBack()).toBe('no-key');
  const failing = await start([new Error('offline')], { hour: 12 });
  expect(await failing.bot.lookBack()).toBe('failed');
  // It waits, and is looked at again by itself.
  expect(failing.bot.world().news.map((n) => n.key)).toEqual(['review']);
  const late = await start([PROPOSAL], { hour: 23 });
  expect(await late.bot.lookBack()).toBe('held');
  expect(late.asked).toHaveLength(1);
});
