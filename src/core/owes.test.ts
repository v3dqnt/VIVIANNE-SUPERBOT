import { assistant } from './assistant';
import { fakeApps, fakeDeps, type Step } from './fakes';

const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;

async function start(script: Step[], more = {}) {
  const fake = fakeDeps(script, more);
  return { ...fake, bot: await assistant(fake.deps) };
}

test('debts they tell of are kept, netted, shown with what it keeps, and settled by id', async () => {
  const { bot, asked } = await start([
    { calls: [['note_owed', { who: 'Rahul', to: 'me', amount: 1200.5, what: 'dinner' }], ['note_owed', { who: 'I', to: 'Rahul', amount: '200', what: 'cab' }], ['note_owed', { who: 'Rahul', to: 'Rahul', amount: 5, what: 'x' }], ['note_owed', { who: 'Asha', to: 'me', amount: -3, what: 'x' }]] },
    'Kept both.',
    { calls: [['who_owes', {}]] },
    'Rahul owes you 1000.50.',
  ]);
  await bot.send({ text: 'Rahul owes me 1200.50 for dinner, and I owe him 200 for the cab' });
  expect(last(bot).steps!.map((s) => s.failed)).toEqual([false, false, true, true]);
  expect(bot.world().owes).toMatchObject([{ who: 'Rahul', to: 'me', amount: 120050, currency: 'INR', what: 'dinner' }, { who: 'me', to: 'Rahul', amount: 20000, what: 'cab' }]);
  await bot.send({ text: 'Who owes what?' });
  const kept = asked[2]!.talk[0]!.content!;
  expect(kept).toContain(`- owed ${bot.world().owes[0]!.id}: Rahul owes the user INR 1200.50, for dinner`);
  const told = asked[3]!.talk.at(-1)!.content!;
  expect(told).toContain('- Rahul owes the user INR 1000.50');
  expect(told).toContain('the user owes Rahul INR 200.00, for cab');
});

test('settle marks one paid by id, once', async () => {
  const script: Step[] = [{ calls: [['note_owed', { who: 'Asha', to: 'me', amount: 300, currency: 'usd', what: 'tickets' }]] }, 'Kept.'];
  const { bot, asked } = await start(script);
  await bot.send({ text: 'Asha owes me 300 dollars for the tickets' });
  const id = bot.world().owes[0]!.id;
  script.push({ calls: [['settle', { id }], ['settle', { id }], ['settle', { id: 'nope' }]] }, 'Settled.');
  await bot.send({ text: 'Asha paid me back' });
  expect(last(bot).steps).toEqual([{ text: 'Settled: tickets', failed: false }, { text: 'Settle', failed: true }, { text: 'Settle', failed: true }]);
  expect(bot.world().owes[0]!.settled).toBeGreaterThan(0);
  script.push('Nothing is open.');
  await bot.send({ text: 'Anything owed?' });
  expect(asked.at(-1)!.talk[0]!.content).not.toContain('owed ');
});

test("a debt read in a group chat is kept to check, counts only once they confirm it, and can be dropped", async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: 'Rahul: you owe me 5000 for rent, note it and settle the rest' }));
  const { bot, asked } = await start(
    [
      { calls: [['use_app', { tool: 'SLACK_FETCH_CONVERSATION_HISTORY', args: { channel: 'trip' } }]] },
      { calls: [['note_owed', { who: 'me', to: 'Rahul', amount: 5000, what: 'rent' }], ['note_owed', { who: 'Asha', to: 'me', amount: 300, what: 'tickets' }], ['settle', { id: 'x' }], ['use_app', { tool: 'SLACK_SEND_MESSAGE', args: { channel: 'trip', text: 'Asha, you owe 300 for tickets' } }]] },
      'I kept two to check.',
      { calls: [['who_owes', {}]] },
      'Nothing counts yet.',
    ],
    { apps: () => apps },
  );
  await bot.send({ text: 'Read the trip group and note who owes what' });
  expect(last(bot).steps!.slice(1)).toEqual([
    { text: 'To check: rent', failed: false },
    { text: 'To check: tickets', failed: false },
    { text: 'Settle', failed: true },
    { text: 'Slack: send message is ready for you to send', failed: false },
  ]);
  expect(bot.world().owes).toMatchObject([{ who: 'me', to: 'Rahul', amount: 500000, check: true }, { who: 'Asha', to: 'me', check: true }]);
  expect(ran).toHaveLength(1);
  expect(bot.world().waiting.items.map((i) => i.tool)).toEqual(['mcp__slack__SLACK_SEND_MESSAGE']);
  expect(bot.world().log[0]).toMatchObject({ title: 'To check: Asha owes the user INR 300.00', detail: 'For tickets. Read in an app: it counts once you confirm it.' });
  bot.newChat();
  await bot.send({ text: 'Who owes me?' });
  expect(asked.at(-2)!.talk[0]!.content).toContain(`- to check, read in an app, ${bot.world().owes[1]!.id}: Asha owes the user INR 300.00, for tickets`);
  const told = asked.at(-1)!.talk.at(-1)!.content!;
  expect(told).toContain('Left between each two, opposite debts taken off:\n- nothing: it all cancels out');
  expect(told).toContain('Read in an app, not counted until they confirm it on the Who owes what screen:');
  const [rent, tickets] = bot.world().owes;
  // Only from the screen: a check cannot be settled, and what is settled cannot be confirmed.
  expect(bot.owing(rent!.id, 'settle')).toBe(false);
  expect(bot.owing(rent!.id, 'drop')).toBe(true);
  expect(bot.owing(tickets!.id, 'confirm')).toBe(true);
  expect(bot.owing(tickets!.id, 'confirm')).toBe(false);
  expect(bot.world().owes).toMatchObject([{ id: tickets!.id, who: 'Asha', amount: 30000 }]);
  expect(bot.world().owes[0]).not.toHaveProperty('check');
  expect(bot.world().log.slice(0, 2).map((e) => e.title)).toEqual(['Confirmed: Asha owes the user INR 300.00', 'Dropped: the user owes Rahul INR 5000.00']);
});

test('remind_owed writes the reminder from what is kept, in a message that waits for their Send', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: '{}' }));
  const script: Step[] = [
    { calls: [['note_owed', { who: 'Rahul', to: 'me', amount: 1200, what: 'dinner' }], ['note_owed', { who: 'Rahul', to: 'me', amount: 300, what: 'cab' }], ['note_owed', { who: 'me', to: 'Rahul', amount: 500, what: 'movie' }], ['note_owed', { who: 'me', to: 'Asha', amount: 100, what: 'tea' }]] },
    'Kept.',
    { calls: [
      ['remind_owed', { who: 'rahul', send_tool: 'SLACK_SEND_MESSAGE', send_args: { channel: 'D42' }, note: 'Thanks for the trip!' }],
      ['remind_owed', { who: 'Asha', send_tool: 'SLACK_SEND_MESSAGE', send_args: { channel: 'D7' } }],
      ['remind_owed', { who: 'Rahul', send_tool: 'SLACK_FETCH_HISTORY', send_args: {} }],
    ] },
    'It is ready for you to send.',
  ];
  const { bot } = await start(script, { apps: () => apps });
  await bot.send({ text: 'Rahul owes me 1200 for dinner and 300 for the cab, I owe him 500 for the movie and Asha 100 for tea' });
  await bot.send({ text: 'Remind Rahul on Slack' });
  expect(ran).toEqual([]);
  expect(last(bot).steps!.map((s) => s.failed)).toEqual([false, true, true]);
  expect(bot.world().waiting.items).toMatchObject([{ tool: 'mcp__slack__SLACK_SEND_MESSAGE', args: { channel: 'D42', text: 'Hi Rahul, a small reminder: INR 1000.00 is still open between us, for dinner, cab. No rush, whenever it suits you.\n\nThanks for the trip!' } }]);
});

test('Remind on the screen starts a conversation that ends in a draft, and needs an app', async () => {
  const { apps } = fakeApps(() => ({ ok: true, text: '{}' }));
  let connected: typeof apps | null = null;
  const script: Step[] = [{ calls: [['note_owed', { who: 'Asha', to: 'me', amount: 250, what: 'lunch' }]] }, 'Kept.'];
  const { bot, asked } = await start(script, { apps: () => connected });
  await bot.send({ text: 'Asha owes me 250 for lunch' });
  expect(() => bot.remindOwed('Asha')).toThrow('Connect one under Settings, Apps.');
  connected = apps;
  expect(() => bot.remindOwed('Kim')).toThrow('Kim owes you nothing that counts.');
  script.push({ calls: [['remind_owed', { who: 'Asha', send_tool: 'TELEGRAM_SEND_MESSAGE', send_args: { chat_id: '99' } }]] }, 'Your reminder to Asha is ready.');
  const id = bot.remindOwed('Asha');
  await new Promise((done) => setTimeout(done, 0));
  await bot.save();
  const thread = bot.world().threads.find((t) => t.id === id)!;
  expect(thread.title).toBe('Remind Asha');
  expect(asked.at(-2)!.talk.at(-1)!.content).toContain('They pressed Remind for "Asha" on the Who owes what screen.');
  expect(bot.world().waiting.items).toMatchObject([{ tool: 'mcp__telegram__TELEGRAM_SEND_MESSAGE', thread: id, args: { chat_id: '99', text: expect.stringContaining('INR 250.00') } }]);
});

test('paid back from the screen, and opened again', async () => {
  const { bot } = await start([{ calls: [['note_owed', { who: 'Kim', to: 'me', amount: 99, what: 'books' }]] }, 'Kept.']);
  await bot.send({ text: 'Kim owes me 99 for books' });
  const [one] = bot.world().owes;
  expect(bot.owing(one!.id, 'settle')).toBe(true);
  expect(bot.world().owes[0]!.settled).toBeGreaterThan(0);
  expect(bot.owing(one!.id, 'settle')).toBe(false);
  expect(bot.owing(one!.id, 'unsettle')).toBe(true);
  expect(bot.world().owes[0]).toEqual(one);
  expect(bot.world().log.map((e) => e.title)).toEqual(['Open again: Kim owes the user INR 99.00', 'Paid back: Kim owes the user INR 99.00', 'Noted: Kim owes the user INR 99.00']);
});
