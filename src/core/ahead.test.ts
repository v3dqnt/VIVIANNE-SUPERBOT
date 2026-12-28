import { assistant } from './assistant';
import { fakeApps, fakeDeps, fakeDisk, type Step } from './fakes';
import type { Deps } from './desk';

const GUESS = '["Any mail from the bank?", "Move my gym?"]';
const read: Step = { calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }]] };
const act: Step = { calls: [['use_app', { tool: 'GOOGLECALENDAR_PATCH_EVENT', args: { event_id: 'gym' } }]] };
const night = new Date(2026, 11, 25, 23).getTime();

async function start(script: Step[], more: Partial<Deps> = {}) {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'one mail' }));
  const fake = fakeDeps(script, { apps: () => apps, ...more });
  const bot = await assistant(fake.deps);
  await bot.send({ text: 'Any mail?' });
  fake.clock.now += 30 * 60_000;
  return { ...fake, ran, bot };
}

test('at night it reads ahead, puts what would change on a card, and rings nothing', async () => {
  const { bot, ran, notes, clock, asked } = await start(['No.', GUESS, read, 'One, about a form.', act]);
  notes.length = 0;
  clock.now = night;
  await bot.tick();
  expect(ran).toEqual([['look', 'GMAIL_FETCH_EMAILS', {}]]);
  expect(notes).toEqual([]);
  expect(bot.world().ahead).toMatchObject({ answers: [{ ask: 'Any mail from the bank?', text: 'One, about a form.' }], cards: 1 });
  expect(bot.world().waiting.items).toMatchObject([{ tool: 'mcp__googlecalendar__GOOGLECALENDAR_PATCH_EVENT' }]);
  expect(bot.used()).toBeLessThanOrEqual(10);
  const before = asked.length;
  clock.now = new Date(2026, 11, 26, 2).getTime();
  await bot.tick();
  expect(asked).toHaveLength(before);
});

test('a night that died is not made again, even after a restart', async () => {
  const disk = fakeDisk();
  const { bot, deps, clock, asked } = await start(['No.', new Error('gone')], { disk });
  clock.now = night;
  await bot.tick();
  const before = asked.length;
  await (await assistant(deps)).tick();
  expect(asked).toHaveLength(before);
});

test('by day, paused, or with no steps to spend, nothing is got ready', async () => {
  const day = await start(['No.']);
  await day.bot.tick();
  expect(day.bot.world().ahead).toBeUndefined();
  const paused = await start(['No.']);
  paused.bot.pause(true);
  paused.clock.now = night;
  await paused.bot.tick();
  expect(paused.bot.world().ahead).toBeUndefined();
  const spent = await start(['No.'], { steps: () => 0 });
  spent.clock.now = night;
  await spent.bot.tick();
  expect(spent.bot.world().ahead).toBeUndefined();
});

test('the morning look hears of it, and reading what was prepared marks the turn as outside', async () => {
  const memory = { flush: async () => {}, waiting: () => 0, trouble: () => null, beside: async () => null, write: async () => [] };
  const { bot, clock, asked } = await start(['No.', 'NOTHING', GUESS, 'A form is due.', 'NOTHING', 'NOTHING', { calls: [['what_was_prepared', {}]] }, 'A form is due.'], { memory: () => memory as never });
  clock.now = night;
  await bot.tick();
  clock.now = new Date(2026, 11, 26, 9).getTime();
  await bot.tick();
  expect(JSON.stringify(asked.at(-1)!.talk)).toContain('say in one line what is ready');
  await bot.send({ text: 'Any mail from the bank?' });
  const thread = bot.world().threads.find((t) => t.id === bot.world().current)!;
  expect(thread.messages.at(-1)!.outside).toBe(2);
});

test('the night asks for an answer and not a verdict, and old answers are not offered again', async () => {
  const { bot, clock, asked } = await start(['No.', GUESS, 'A form is due.', 'NOTHING', 'Hello.']);
  clock.now = night;
  await bot.tick();
  expect(asked[2]!.talk[0]!.content).not.toContain('{"tell"');
  clock.now = new Date(2026, 11, 28, 12).getTime();
  await bot.send({ text: 'Hi' });
  expect(asked.at(-1)!.tools).not.toContain('what_was_prepared');
  expect(JSON.stringify(asked.at(-1)!.talk)).not.toContain('got ready overnight');
});

test('cards from the night are pinged in the morning even when the model would keep quiet', async () => {
  const memory = { flush: async () => {}, waiting: () => 0, trouble: () => null, beside: async () => null, write: async () => [] };
  const quiet = '{"tell":"quiet","why":"nothing","say":""}';
  const { bot, notes, clock, asked } = await start(['No.', 'NOTHING', '["Move my gym?"]', act, quiet], { memory: () => memory as never });
  clock.now = night;
  await bot.tick();
  notes.length = 0;
  clock.now = new Date(2026, 11, 26, 9).getTime();
  await bot.tick();
  expect(asked.at(-1)!.talk[0]!.content).toContain('{"tell"');
  expect(notes).toMatchObject([{ body: '1 suggestion waits for your yes.' }]);
});
