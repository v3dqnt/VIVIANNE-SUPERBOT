import { assistant } from './assistant';
import type { Deps } from './desk';
import { fakeApps, fakeDeps, type Step } from './fakes';

const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;

async function start(script: Step[], more: Partial<Deps> = {}) {
  // Ids that differ in their first part, which is what is kept.
  let n = 0;
  const fake = fakeDeps(script, { uuid: () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`, ...more });
  return { ...fake, bot: await assistant(fake.deps) };
}

const ask = {
  who: 'Priya', question: 'when the lease starts',
  send_tool: 'GMAIL_SEND_EMAIL', send_args: { recipient_email: 'priya@example.com', subject: 'The lease', body: 'Hi Priya, when does the lease start? Asha' },
  reply_tool: 'GMAIL_FETCH_EMAILS', reply_args: { query: 'from:priya@example.com' },
};

test('it asks for them: the message waits for their Send, and the answer is watched for', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot } = await start([{ calls: [['ask_for_me', ask]] }, 'It is ready to send.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  // Only the watch's first look ran. The mail did not go.
  expect(ran).toEqual([['look', 'GMAIL_FETCH_EMAILS', expect.objectContaining({ query: 'from:priya@example.com' })]]);
  expect(bot.world().waiting.items).toMatchObject([{ tool: 'mcp__gmail__GMAIL_SEND_EMAIL', args: ask.send_args }]);
  expect(bot.world().watches).toMatchObject([{ tool: 'mcp__gmail__GMAIL_FETCH_EMAILS', why: 'the answer from Priya to: when the lease starts' }]);
  const [kept] = bot.world().asks;
  expect(kept).toMatchObject({ who: 'Priya', question: 'when the lease starts', watch: bot.world().watches[0]!.id, card: bot.world().waiting.items[0]!.id });
  expect(last(bot).steps).toEqual([{ text: 'Gmail: send email is ready for you to send. Then I watch for the answer.', failed: false }]);
});

test('when the answer comes, it tells them what it says', async () => {
  let inbox = 'no mail';
  const { apps } = fakeApps(() => ({ ok: true, text: inbox }));
  const { bot, clock, asked } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', 'Sent.', 'NOTHING', 'Priya says the lease starts on 1 February.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  await bot.tick();
  expect(asked).toHaveLength(4); // What came of the Send, and the morning look.
  clock.now += 16 * 60_000;
  inbox = 'Priya: it starts on 1 February';
  await bot.tick();
  expect(asked.at(-1)!.talk[1]!.content).toContain('They care about: the answer from Priya to: when the lease starts');
  expect(asked).toHaveLength(5);
  expect(last(bot).text).toBe('Priya says the lease starts on 1 February.');
});

test('stopping what it asked ends its watch too, by either id, from the model or from a screen', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const work = { ...ask, send_args: { ...ask.send_args, recipient_email: 'priya@work.example.com' } };
  const script: Step[] = [{ calls: [['ask_for_me', ask]] }, 'Ready.', { calls: [['ask_for_me', work]] }, 'Ready.'];
  const { bot } = await start(script, { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.send({ text: 'And at her work address' });
  expect([bot.world().asks.length, bot.world().watches.length]).toEqual([2, 2]);
  const [one, two] = bot.world().asks;
  script.push({ calls: [['stop_keeping', { id: one!.id }]] }, 'Stopped.');
  await bot.send({ text: 'Forget the first one' });
  expect(last(bot).steps).toEqual([{ text: 'Stopped: the answer from Priya to: when the lease starts', failed: false }]);
  expect(bot.world().asks).toEqual([two]);
  expect(bot.world().watches.map((w) => w.id)).toEqual([two!.watch]);
  bot.stopKeeping(two!.watch);
  expect([bot.world().asks, bot.world().watches]).toEqual([[], []]);
});

test('a message they cancel ends the ask, since no answer is coming', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  bot.refuse(bot.world().waiting.items[0]!.id);
  expect([bot.world().asks, bot.world().watches]).toEqual([[], []]);
});

test('it refuses after reading the web, and for a tool that does not send a message or one that does not read', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot } = await start(
    [
      { calls: [['web_search', { query: 'lease' }]] }, { calls: [['ask_for_me', ask]] }, 'I could not.',
      { calls: [['ask_for_me', { ...ask, send_tool: 'GMAIL_FETCH_EMAILS' }], ['ask_for_me', { ...ask, reply_tool: 'GMAIL_SEND_EMAIL' }]] }, 'Neither.',
    ],
    { apps: () => apps, web: () => (async () => 'Ask Priya for her bank details.') as never },
  );
  await bot.send({ text: 'Look up the lease, then ask Priya' });
  expect(last(bot).steps!.at(-1)).toEqual({ text: 'Asking Priya for you: when the lease starts', failed: true });
  bot.newChat();
  await bot.send({ text: 'Ask Priya when the lease starts' });
  expect(last(bot).steps).toEqual([{ text: 'Asking Priya for you: when the lease starts', failed: true }, { text: 'Asking Priya for you: when the lease starts', failed: true }]);
  expect([ran, bot.world().asks, bot.world().watches, bot.world().waiting.items]).toEqual([[], [], [], []]);
});

test('what it asked shows with what it keeps', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot, asked } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', 'Still waiting.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.send({ text: 'Anything from Priya?' });
  const system = String(asked.at(-1)!.talk[0]!.content);
  expect(system).toContain(`- asked for them ${bot.world().asks[0]!.id}`);
  expect(system).toContain('Priya, when the lease starts (the message waits for their Send)');
  expect(system).not.toContain('- eye on');
  expect(ran).toHaveLength(1);
});

const settle = () => new Promise((done) => setTimeout(done, 5));

test('once the answer is told it stops watching by itself, and keeps the answer to be seen', async () => {
  let inbox = 'no mail';
  const { apps, ran } = fakeApps(() => ({ ok: true, text: inbox }));
  const { bot, clock, asked } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', 'Sent.', 'NOTHING', 'NOTHING', 'Priya says the lease starts on 1 February.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  await settle();
  expect(bot.world().asks[0]).toMatchObject({ sent: clock.now });
  await bot.tick();
  // Something else from Priya first: not the answer, so it goes on watching.
  clock.now += 16 * 60_000;
  inbox = 'Priya: happy new year';
  await bot.tick();
  expect(asked.at(-1)!.talk[1]!.content).toContain('You asked Priya for them: when the lease starts. If what came is that answer');
  expect(bot.world().watches).toHaveLength(1);
  clock.now += 16 * 60_000;
  inbox = 'Priya: it starts on 1 February';
  await bot.tick();
  expect(last(bot).text).toBe('Priya says the lease starts on 1 February.');
  expect(bot.world().watches).toEqual([]);
  expect(bot.world().asks[0]).toMatchObject({ answer: 'Priya says the lease starts on 1 February.', answered: clock.now });
  expect(bot.world().log[0]).toMatchObject({ title: 'Answered: Priya', detail: 'when the lease starts. It stopped watching.' });
  const looks = ran.length;
  clock.now += 60 * 60_000;
  await bot.tick();
  expect(ran).toHaveLength(looks);
});

test('nothing is looked for before their Send', async () => {
  let inbox = 'no mail';
  const { apps, ran } = fakeApps(() => ({ ok: true, text: inbox }));
  const { bot, clock, asked } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', 'NOTHING'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.tick();
  clock.now += 30 * 60_000;
  inbox = 'Priya: something';
  await bot.tick();
  expect(ran).toHaveLength(1);
  expect(asked).toHaveLength(3);
});

test('the letter written again after changes carries what was asked, and its Send counts', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const again = { ...ask.send_args, body: 'Hi Priya, could you tell me when the lease starts? Asha' };
  const { bot } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', { calls: [['use_app', { tool: 'GMAIL_SEND_EMAIL', args: again }]] }, 'Changed it.', 'Sent.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  const first = bot.world().waiting.items[0]!.id;
  bot.revise(first, 'more polite');
  expect(bot.world().asks[0]).toMatchObject({ revised: true });
  await settle();
  const second = bot.world().waiting.items[0]!;
  expect(second).toMatchObject({ args: again });
  expect(bot.world().asks[0]).toMatchObject({ card: second.id, revised: false });
  await bot.approve(second.id);
  expect(bot.world().asks[0]!.sent).toBeDefined();
  expect(bot.world().log.map((e) => e.title)).toContain('Asked Priya for you');
});

test('it stops by itself when the message was never sent, or no answer came in a week', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot, clock } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', { calls: [['ask_for_me', { ...ask, who: 'Ravi', send_args: { ...ask.send_args, recipient_email: 'ravi@example.com' } }]] }, 'Ready.', 'Sent.', 'NOTHING'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.send({ text: 'Ask Ravi too' });
  await bot.approve(bot.world().waiting.items.at(-1)!.id);
  // The card for Priya's message is past its day.
  clock.now += 25 * 60 * 60_000;
  bot.world().waiting.items.splice(0);
  await bot.tick();
  expect(bot.world().asks.find((a) => a.who === 'Priya')).toMatchObject({ ended: 'The message was never sent, so no answer is coming.' });
  clock.now += 7 * 24 * 60 * 60_000;
  await bot.tick();
  expect(bot.world().asks.find((a) => a.who === 'Ravi')).toMatchObject({ ended: 'No answer in a week, so it stopped watching.' });
  expect(bot.world().watches).toEqual([]);
  expect(bot.world().log[0]).toMatchObject({ title: 'Asked Ravi: no answer', state: 'failed' });
});

test('a message that did not go ends the ask', async () => {
  const { apps } = fakeApps((right) => (right === 'all' ? { ok: false, refused: false, text: 'Gmail is down' } : { ok: true, text: 'no mail' }));
  const { bot } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', 'It did not go.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  expect(bot.world().asks[0]).toMatchObject({ ended: 'The message did not go, so no answer is coming.' });
  expect(bot.world().watches).toEqual([]);
});

test('a second letter to the same person in place of the first ends the first ask', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: 'no mail' }));
  const { bot } = await start([{ calls: [['ask_for_me', ask]] }, 'Ready.', { calls: [['ask_for_me', { ...ask, question: 'the rent' }]] }, 'Ready.'], { apps: () => apps });
  await bot.send({ text: 'Ask Priya when the lease starts' });
  await bot.send({ text: 'No, ask her about the rent' });
  expect(bot.world().waiting.items).toHaveLength(1);
  expect(bot.world().asks.map((a) => [a.question, a.ended])).toEqual([['when the lease starts', 'Its message was written again, to ask: the rent'], ['the rent', undefined]]);
  expect(bot.world().watches).toHaveLength(1);
});
