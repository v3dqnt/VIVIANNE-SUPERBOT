import { assistant } from './assistant';
import { fakeDeps, fakeDisk, type Step } from './fakes';
import { WAITS } from './outbox';
import { SarvamError } from './sarvam';

const settle = () => new Promise((done) => setTimeout(done, 5));
/** What `sarvam.ts` throws when no answer came. */
const away = () => new SarvamError('Sarvam could not be reached. Check your connection.', 0);
const said = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads[0]!.messages.map((m) => [m.from, m.text]);

async function start(script: Step[], disk = fakeDisk()) {
  const fake = fakeDeps(script, { disk });
  return { ...fake, bot: await assistant(fake.deps) };
}

test('with no connection the message waits, and goes once on the next tick', async () => {
  const { bot, asked } = await start([away(), 'The shop opens at 10.']);
  await bot.send({ text: 'When does the shop open?' });
  expect(said(bot)).toEqual([['you', 'When does the shop open?'], ['bot', WAITS]]);
  expect(bot.world().outbox).toMatchObject([{ text: 'When does the shop open?' }]);
  await bot.tick();
  expect(said(bot)).toEqual([['you', 'When does the shop open?'], ['bot', 'The shop opens at 10.']]);
  expect(bot.world().threads[0]!.messages.at(-1)).toMatchObject({ failed: false, streaming: false });
  expect(bot.world().outbox).toEqual([]);
  await bot.tick();
  expect(asked).toHaveLength(2);
});

test('while there is still none, each new message waits behind the ones before it, and all go in order', async () => {
  const { bot, asked } = await start([away(), away(), away(), 'First answer.', 'Second answer.']);
  await bot.send({ text: 'One' });
  // The first is tried again before the second, and finds none either.
  await bot.send({ text: 'Two' });
  expect(bot.world().outbox.map((o) => o.text)).toEqual(['One', 'Two']);
  expect(asked.map((a) => a.talk.at(-1)!.content)).toEqual(['One', 'One', 'Two']);
  await bot.tick();
  expect(said(bot)).toEqual([['you', 'One'], ['bot', 'First answer.'], ['you', 'Two'], ['bot', 'Second answer.']]);
  expect(asked).toHaveLength(5);
});

test('later sends are answered as things stood when each was said', async () => {
  const { bot, asked } = await start([away(), away(), 'Answer to one.', 'Answer to two.', 'Answer to three.']);
  await bot.send({ text: 'One' });
  // A tick finds no connection either.
  await bot.tick();
  expect(bot.world().outbox).toHaveLength(1);
  await bot.send({ text: 'Two' });
  await settle();
  await bot.send({ text: 'Three' });
  await settle();
  expect(said(bot)).toEqual([['you', 'One'], ['bot', 'Answer to one.'], ['you', 'Two'], ['bot', 'Answer to two.'], ['you', 'Three'], ['bot', 'Answer to three.']]);
  // The one that waited saw only what came before it.
  expect(asked[2]!.talk.slice(1).map((l) => l.content)).toEqual(['One']);
  expect(bot.world().outbox).toEqual([]);
});

test('a refusal is not kept for later, and neither is a turn in which something was already done', async () => {
  const busy = await start([new SarvamError('Sarvam is busy. Try again in a minute.', 429)]);
  await busy.bot.send({ text: 'Hi' });
  expect(busy.bot.world().threads[0]!.messages.at(-1)).toMatchObject({ failed: true, text: 'Sarvam is busy. Try again in a minute.' });
  expect(busy.bot.world().outbox).toEqual([]);

  const half = await start([{ calls: [['remind', { text: 'Tea', in_minutes: 30 }]] }, away()]);
  await half.bot.send({ text: 'Remind me about tea' });
  expect(half.bot.world().threads[0]!.messages.at(-1)).toMatchObject({ failed: true, text: expect.stringContaining('could not be reached') });
  expect(half.bot.world().outbox).toEqual([]);
  expect(half.bot.world().reminders).toHaveLength(1);
});

test('it waits through a restart, and stopping one means it is not sent', async () => {
  const disk = fakeDisk();
  const first = await start([away(), away(), away()], disk);
  await first.bot.send({ text: 'Keep me' });
  await first.bot.send({ text: 'Drop me' });
  await first.bot.save();
  await first.bot.close();
  const again = await start(['Kept and answered.'], disk);
  expect(again.bot.world().outbox.map((o) => o.text)).toEqual(['Keep me', 'Drop me']);
  await again.bot.stop(again.bot.world().outbox[1]!.id);
  await again.bot.tick();
  expect(said(again.bot)).toEqual([['you', 'Keep me'], ['bot', 'Kept and answered.'], ['you', 'Drop me'], ['bot', 'Not sent.']]);
  expect(again.asked).toHaveLength(1);
});
