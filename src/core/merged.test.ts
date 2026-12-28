/** Where two features meet. */
import type { Bot as Computers } from '../client/bot';
import { toDna, dnaText, parseDna } from '../logic/dna';
import { DEFAULT } from '../bot/bot';
import { assistant } from './assistant';
import { fakeApps, fakeDeps, fakeDisk } from './fakes';
import { REVOKED } from './permissions';
import * as sets from './tools';
import { load } from './world';

test('no two tools have one name', () => {
  const lists = Object.values(sets).flatMap((v) => (Array.isArray(v) ? v : [v]));
  const tools = new Set(lists);
  const names = [...tools].map((t) => (t as { function?: { name: string }; name?: string }).function?.name ?? (t as { name: string }).name);
  expect(names.every(Boolean)).toBe(true);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});

test('a world saved before these features loads with each new store empty', async () => {
  const disk = fakeDisk();
  await disk.write('world.json', JSON.stringify({ reminders: [], watches: [], log: [], held: [], words: [] }));
  const world = await load(disk);
  expect(world).toMatchObject({ chains: [], asks: [], outbox: [], history: [], whatIfs: [], owes: [], bots: [], keptBots: [], wearing: null, revoked: [], parked: [], named: [], placed: [] });
});

test('a tool that was taken away is not reached by a reminder of money or a message to a bot', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'sent' }));
  const { deps, asked } = fakeDeps(
    [
      { calls: [['note_owed', { who: 'Rahul', to: 'me', amount: 500, what: 'dinner' }]] },
      'Noted.',
      { calls: [['message_bot', { to: 'Rahul', intent: 'ask', about: 'dinner', body: 'Free Friday?', send_tool: 'GMAIL_SEND_EMAIL', send_args: { to: 'r@x.test', body: 'Hi' } }]] },
      { calls: [['remind_owed', { who: 'Rahul', send_tool: 'GMAIL_SEND_EMAIL', send_args: { recipient_email: 'r@x.test' } }]] },
      'Not allowed.',
    ],
    { apps: () => apps },
  );
  const bot = await assistant(deps);
  await bot.send({ text: 'Rahul owes me 500 for dinner' });
  bot.revoke('mcp__gmail__GMAIL_SEND_EMAIL');
  await bot.send({ text: 'Remind him, and ask his bot about Friday' });
  expect(ran).toEqual([]);
  // Both calls were made, and each was told it is not allowed.
  const results = asked.at(-1)!.talk.filter((t) => String(t.content).includes(REVOKED));
  expect(results).toHaveLength(2);
  expect(bot.world().owes).toHaveLength(1);
  expect(bot.world().waiting.items).toEqual([]);
});

test('a shared bot brings no watch of a tool that was taken away', async () => {
  const { deps } = fakeDeps([]);
  const bot = await assistant(deps);
  bot.revoke('mcp__gmail__GMAIL_FETCH_EMAILS');
  const read = parseDna(dnaText(toDna({ ...DEFAULT, id: 'x', name: 'Mail', model: 'sarvam-105b', read_tools: ['mcp__gmail__GMAIL_FETCH_EMAILS'], checks: [{ tool: 'mcp__gmail__GMAIL_FETCH_EMAILS', args: {}, every_minutes: 30 }] })));
  if (!read.ok) throw new Error(read.why.join());
  expect(bot.takeDna(read.dna, 'Mail', { keep: false, watch: true })).toMatchObject({ watching: 0 });
  expect(bot.world().watches).toEqual([]);
});

const order = async (args: Record<string, unknown>, computers: object) => {
  const { deps } = fakeDeps([{ calls: [['start_work', { kind: 'superbot', title: 'Report', task: 'Write it', ...args }]] }, 'Say yes.'], { computers: () => computers as Computers, auto: () => false });
  const bot = await assistant(deps);
  await bot.send({ text: 'Write the report' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  return bot;
};
const machine = { id: 'm', name: 'PC', cloud: false, live: true, seen_at: 0, supports: ['kind'], seats: [{ id: 'sarvam', name: 'Sarvam', kind: 'api', models: [{ id: 'sarvam-105b', name: 'Sarvam 105B' }] }] };
const given = () => jest.fn(() => new Promise<void>(() => {}));

test('work they asked to keep in the cloud is not called handed on by the phone', async () => {
  const give = given();
  const bot = await order({ place: 'cloud' }, { machines: async () => [], cloud: async () => true, give, follow: jest.fn() });
  expect(give).toHaveBeenCalled();
  expect(bot.world().works[0]!.handed).toBeUndefined();
});

test('what the phone hands on goes to their computer when there is no cloud machine', async () => {
  const give = given();
  const computers = { machines: async () => [machine], cloud: async () => false, give, follow: jest.fn() } as unknown as Computers;
  const { deps } = fakeDeps([{ calls: [['run_code', { code: 'x' }]] }, 'It needs code.'], { computers: () => computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Plot my spending' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  expect(give).toHaveBeenCalled();
  expect(bot.world().works[0]!.handed).toBe('it needs code to be run');
});
