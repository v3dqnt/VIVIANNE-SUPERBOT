import { assistant } from './assistant';
import { fakeApps, fakeDeps, fakeDisk, type Step } from './fakes';
import type { Deps } from './desk';

const EVENT = { event_id: 'gym', start: '07:00' };
const suggest: Step = { calls: [['propose', { tool: 'GOOGLECALENDAR_PATCH_EVENT', args: EVENT, why: 'You slept late all week.' }]] };
const settle = () => new Promise((done) => setTimeout(done, 20));

async function start(script: Step[], more: Partial<Deps> = {}) {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: '{}' }));
  const fake = fakeDeps(script, { apps: () => apps, ...more });
  return { ...fake, ran, bot: await assistant(fake.deps) };
}

test('a suggestion runs nothing in auto mode, and its yes runs the stored call once, after a restart too', async () => {
  const disk = fakeDisk();
  const { bot, ran, deps } = await start([suggest, 'It is on a card.', 'Moved.'], { disk });
  await bot.send({ text: 'Any ideas for my mornings?' });
  expect(ran).toEqual([]);
  expect(bot.world().waiting.items).toMatchObject([{ args: EVENT, why: 'You slept late all week.' }]);
  await bot.save();
  const again = await assistant(deps);
  const [card] = again.world().waiting.items;
  await again.approve(card!.id);
  await expect(again.approve(card!.id)).rejects.toThrow('no longer open');
  expect(ran).toEqual([['all', 'GOOGLECALENDAR_PATCH_EVENT', EVENT]]);
});

test('a comment uses up the old card, and the changed one waits too, in auto mode', async () => {
  const later = { ...EVENT, start: '08:00' };
  const { bot, ran } = await start([suggest, 'Ok.', { calls: [['use_app', { tool: 'GOOGLECALENDAR_PATCH_EVENT', args: later }], ['remind', { text: 'x', in_minutes: 5 }]] }, 'Here it is again.']);
  await bot.send({ text: 'Ideas?' });
  const [old] = bot.world().waiting.items;
  bot.revise(old!.id, 'Make it 8');
  await settle();
  await expect(bot.approve(old!.id)).rejects.toThrow('no longer open');
  expect(bot.world().waiting.items).toMatchObject([{ args: later }]);
  expect(bot.world().waiting.items[0]!.id).not.toBe(old!.id);
  expect(bot.world().reminders).toEqual([]);
  expect(ran).toEqual([]);
});

test('a comment that could not be taken up gives the card back', async () => {
  const { bot } = await start([suggest, 'Ok.', new Error('Sarvam is busy.')]);
  await bot.send({ text: 'Ideas?' });
  bot.revise(bot.world().waiting.items[0]!.id, 'Make it 8');
  await settle();
  expect(bot.world().waiting.items).toMatchObject([{ args: EVENT, why: 'You slept late all week.' }]);
});

test('a reading tool cannot be suggested', async () => {
  const { bot } = await start([{ calls: [['propose', { tool: 'GMAIL_FETCH_EMAILS', args: {}, why: 'x' }]] }, 'No.']);
  await bot.send({ text: 'Ideas?' });
  expect(bot.world().waiting.items).toEqual([]);
});

test('a turn that broke off after making the changed card does not bring the old one back', async () => {
  const later = { ...EVENT, start: '08:00' };
  const { bot } = await start([suggest, 'Ok.', { calls: [['use_app', { tool: 'GOOGLECALENDAR_PATCH_EVENT', args: later }]] }, new Error('Sarvam is busy.')]);
  await bot.send({ text: 'Ideas?' });
  bot.revise(bot.world().waiting.items[0]!.id, 'Make it 8');
  await settle();
  expect(bot.world().waiting.items.map((n) => n.args)).toEqual([later]);
});
