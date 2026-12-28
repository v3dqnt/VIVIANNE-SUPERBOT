import { assistant } from './assistant';
import type { Deps } from './desk';
import { fakeApps, fakeDeps, type Step } from './fakes';
import { REVOKED, TAKEN } from './permissions';

const FETCH = 'mcp__gmail__GMAIL_FETCH_EMAILS';
const ADD = 'mcp__todoist__TODOIST_CREATE_TASK';
const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;

async function start(script: Step[], more: Partial<Deps> = {}) {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'one mail' }));
  const fake = fakeDeps(script, { apps: () => apps, ...more });
  return { ...fake, ran, bot: await assistant(fake.deps) };
}

test('a tool taken away is refused until it is allowed again, and then runs as before', async () => {
  const { bot, ran, asked } = await start([
    { calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }], ['use_app', { tool: 'TODOIST_CREATE_TASK', args: { content: 'Milk' } }]] }, 'One mail, and milk is added.',
    { calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }]] }, 'I may not read your mail now.',
    { calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }]] }, 'One mail.',
  ]);
  await bot.send({ text: 'Mail, and add milk' });
  expect(bot.world().tools).toEqual({ read: [FETCH], act: [ADD] });
  bot.revoke(FETCH);
  expect(bot.world()).toMatchObject({ tools: { read: [], act: [ADD] }, revoked: [FETCH] });
  expect(bot.world().log[0]).toMatchObject({ title: 'Gmail: fetch emails', detail: 'You took this away.' });
  await bot.send({ text: 'Any mail?' });
  expect(ran).toHaveLength(2);
  expect(asked[3]!.talk.at(-1)!.content).toBe(REVOKED);
  expect(last(bot).steps).toEqual([{ text: 'Gmail: fetch emails is not allowed', failed: true }]);
  bot.allow(FETCH);
  expect(bot.world().revoked).toEqual([]);
  await bot.send({ text: 'Any mail now?' });
  expect(ran).toHaveLength(3);
  expect(bot.world().tools.read).toEqual([FETCH]);
});

test('taking away a tool stops what watches with it, and it cannot be watched again', async () => {
  const { bot, ran } = await start([
    { calls: [['watch', { tool: 'GMAIL_FETCH_EMAILS', args: {}, every_minutes: 5, why: 'a mail from the bank' }]] }, 'Watching.',
    { calls: [['watch', { tool: 'GMAIL_FETCH_EMAILS', args: {}, every_minutes: 5, why: 'a mail from the bank' }]] }, 'I may not.',
  ]);
  await bot.send({ text: 'Watch my mail for the bank' });
  expect(bot.world().watches).toHaveLength(1);
  bot.revoke(FETCH);
  expect(bot.world().watches).toEqual([]);
  expect(bot.world().log.map((e) => e.title)).toContain('Stopped: a mail from the bank');
  await bot.send({ text: 'Watch it again' });
  expect(bot.world().watches).toEqual([]);
  expect(last(bot).steps).toEqual([{ text: 'Keeping an eye on: a mail from the bank', failed: true }]);
  expect(ran).toHaveLength(1);
});

test('a yes for a tool taken away is refused and stays open, so it can be given once it is allowed', async () => {
  const { bot, ran } = await start([{ calls: [['use_app', { tool: 'GMAIL_DELETE_MESSAGE', args: { id: '7' } }]] }, 'It waits for you.', 'Deleted.'], {});
  await bot.send({ text: 'Delete that draft' });
  const [item] = bot.world().waiting.items;
  bot.revoke('mcp__gmail__GMAIL_DELETE_MESSAGE');
  await expect(bot.approve(item!.id)).rejects.toThrow(TAKEN);
  expect(bot.world().waiting.items).toHaveLength(1);
  bot.allow('mcp__gmail__GMAIL_DELETE_MESSAGE');
  await bot.approve(item!.id);
  expect(ran).toEqual([['all', 'GMAIL_DELETE_MESSAGE', { id: '7' }]]);
});

test('working by itself, it does not meet a tool taken away again', async () => {
  const { bot, ran, asked } = await start([
    { calls: [['remind', { text: 'Tea', at: '2026-12-26T16:00' }]] }, 'Set.',
    { calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }]] }, 'NOTHING',
  ]);
  await bot.send({ text: 'Tea tomorrow at 4' });
  bot.revoke(FETCH);
  // The morning look wakes it, and it tries the mail.
  await bot.tick();
  expect(asked).toHaveLength(4);
  expect(asked[3]!.talk.at(-1)!.content).toBe('Error: that is not one of your tools.');
  expect(ran).toEqual([]);
  expect(bot.world().tools.read).toEqual([]);
});

test('only an app tool by its full name can be taken away', async () => {
  const { bot } = await start([]);
  bot.revoke('GMAIL_FETCH_EMAILS');
  bot.revoke('mcp__superbot__start_work');
  expect(bot.world().revoked).toEqual([]);
});
