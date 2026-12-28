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
  // It stays sorted as it was, so that allowing it again brings back what it may do.
  expect(bot.world()).toMatchObject({ tools: { read: [FETCH], act: [ADD] }, revoked: [FETCH] });
  expect(bot.world().log[0]).toMatchObject({ title: 'Gmail: fetch emails', detail: 'You took this away.' });
  await bot.send({ text: 'Any mail?' });
  expect(ran).toHaveLength(2);
  expect(asked[3]!.talk.at(-1)!.content).toBe(REVOKED);
  expect(asked[2]!.talk[0]!.content).toContain('taken away by them, under Settings, App permissions; only they can allow it again there: Gmail: fetch emails');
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

test('asked in the chat, all of an app is taken away, also what it has not met; what watched it is offered back once allowed', async () => {
  const { bot, ran, asked, clock } = await start([
    { calls: [['watch', { tool: 'GMAIL_FETCH_EMAILS', args: {}, every_minutes: 15, why: 'a mail from the bank' }]] }, 'Watching.',
    { calls: [['take_away', { app: 'gmail' }]] }, 'Done. I will not use Gmail until you allow it.',
    { calls: [['use_app', { tool: 'GMAIL_SEND_EMAIL', args: { to: 'a@b.co', body: 'x' } }]] }, 'I may not use Gmail now.',
  ]);
  await bot.send({ text: 'Watch my mail for the bank' });
  ran.length = 0;
  await bot.send({ text: 'Stop using my Gmail completely' });
  expect(bot.world().revoked).toEqual(['mcp__gmail__*']);
  expect(bot.world().watches).toEqual([]);
  expect(bot.world().parked).toMatchObject([{ why: 'a mail from the bank' }]);
  expect(asked[3]!.talk.at(-1)!.content).toContain('What watched it stopped: a mail from the bank');
  expect(last(bot).steps).toEqual([{ text: 'Took away Gmail, all of it', failed: false }]);
  // A Gmail tool it never met is taken away too.
  await bot.send({ text: 'Email a@b.co' });
  expect(last(bot).steps).toEqual([{ text: 'Gmail: send email is not allowed', failed: true }]);
  expect(ran).toEqual([]);
  // Taken away, nothing is offered back yet.
  expect(bot.offered()).toEqual([]);
  expect(bot.allowApp('gmail')).toBe(true);
  expect(bot.world().revoked).toEqual([]);
  const [w] = bot.offered();
  expect(w).toMatchObject({ why: 'a mail from the bank' });
  expect(bot.watchAgain(w!.id)).toBe(true);
  expect([bot.world().watches.length, bot.world().parked.length]).toEqual([1, 0]);
  expect(bot.world().log[0]).toMatchObject({ title: 'Watching again: a mail from the bank' });
  // It only reads, as before, so it is looked at by itself again when it is due.
  clock.now += 16 * 60_000;
  await bot.tick();
  expect(ran).toContainEqual(['look', 'GMAIL_FETCH_EMAILS', expect.anything()]);
});

test('a watch offered back can be let go, and none comes back while its tool is still taken away', async () => {
  const { bot } = await start([{ calls: [['watch', { tool: 'GMAIL_FETCH_EMAILS', args: {}, every_minutes: 15, why: 'the bank' }]] }, 'Watching.']);
  await bot.send({ text: 'Watch for the bank' });
  bot.revoke(FETCH);
  bot.revokeApp('gmail');
  bot.allow(FETCH);
  // All of Gmail is still taken away.
  expect(bot.offered()).toEqual([]);
  expect(bot.watchAgain(bot.world().parked[0]!.id)).toBe(false);
  bot.allowApp('gmail');
  bot.letGo(bot.offered()[0]!.id);
  expect([bot.offered(), bot.world().parked, bot.world().watches]).toEqual([[], [], []]);
});

test('only the person takes something away: not after an app or a page was read, and not a name it does not know', async () => {
  const { bot, asked } = await start([{ calls: [['use_app', { tool: 'GMAIL_FETCH_EMAILS', args: {} }], ['take_away', { app: 'slack' }]] }, 'I could not.']);
  await bot.send({ text: 'Read my mail' });
  expect(asked[1]!.talk.at(-1)!.content).toContain('not after reading an app or the web');
  expect(bot.world().revoked).toEqual([]);
  const other = await start([{ calls: [['take_away', { app: 'Google Calendar' }]] }, 'I could not.']);
  await other.bot.send({ text: 'Stop calendar' });
  expect(other.asked[1]!.talk.at(-1)!.content).toContain('not an app or tool it knows');
  expect(other.bot.world().revoked).toEqual([]);
});
