import { assistant } from './assistant';
import { fakeApps, fakeDeps, fakeDisk, type Step } from './fakes';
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
  expect(bot.world().log[0]).toMatchObject({ title: 'When does the shop open?', detail: 'Went once there was a connection.', state: 'done' });
  await bot.tick();
  expect(asked).toHaveLength(2);
});

test('one that waited long is answered knowing when it was said', async () => {
  const { bot, asked, clock } = await start([away(), 'Done, for 10:10.', 'Hi.']);
  await bot.send({ text: 'Remind me in 10 minutes' });
  clock.now += 60 * 60_000;
  await bot.tick();
  expect(asked[1]!.talk[0]!.content).toContain('while the phone had no connection');
  await bot.send({ text: 'Hi' });
  expect(asked[2]!.talk[0]!.content).not.toContain('no connection');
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

test('a voice note with no connection waits, is heard once it goes, and is not heard twice', async () => {
  const fake = fakeDeps([away(), 'It is 30 degrees.']);
  const hear = jest.fn().mockRejectedValueOnce(away()).mockResolvedValue({ text: 'How hot is it?', language: 'en-IN' });
  const sarvam = { ...fake.deps.sarvam()!, hear };
  const bot = await assistant({ ...fake.deps, sarvam: () => sarvam });
  await bot.send({ text: '', voice: { uri: 'file:///note.aac', ms: 1200 } });
  expect(said(bot)).toEqual([['you', ''], ['bot', WAITS]]);
  expect(bot.world().outbox).toMatchObject([{ voice: { uri: 'file:///note.aac', ms: 1200 } }]);
  // Heard now, but the model still cannot be reached: it waits again, with what was heard.
  await bot.tick();
  expect(said(bot)).toEqual([['you', 'How hot is it?'], ['bot', WAITS]]);
  await bot.tick();
  expect(said(bot)).toEqual([['you', 'How hot is it?'], ['bot', 'It is 30 degrees.']]);
  expect(hear).toHaveBeenCalledTimes(2);
  expect(fake.asked.at(-1)!.talk.at(-1)!.content).toBe('How hot is it?');
  expect(bot.world().outbox).toEqual([]);
});

test('a file with no connection waits by where the phone keeps it, and is read once it goes', async () => {
  const fake = fakeDeps(['That receipt is for 450 rupees.']);
  const look = jest.fn().mockRejectedValueOnce(away()).mockResolvedValue('A receipt for 450 rupees.');
  const sarvam = { ...fake.deps.sarvam()!, look };
  const file = jest.fn((kept: { name: string; size: number; path: string }) => ({ ...kept, bytes: async () => new Uint8Array([1]) }));
  const bot = await assistant({ ...fake.deps, sarvam: () => sarvam, file });
  await bot.send({ text: 'What is this?', files: [{ name: 'photo.jpg', size: 1, path: 'files/photo.jpg', bytes: async () => new Uint8Array([1]) }] });
  expect(bot.world().outbox).toMatchObject([{ text: 'What is this?', files: [{ name: 'photo.jpg', path: 'files/photo.jpg' }] }]);
  await bot.tick();
  expect(file).toHaveBeenCalledWith({ name: 'photo.jpg', size: 1, path: 'files/photo.jpg' });
  expect(said(bot)).toEqual([['you', 'What is this?'], ['bot', 'That receipt is for 450 rupees.']]);
  expect(bot.world().threads[0]!.messages[0]!.read).toContain('A receipt for 450 rupees.');
});

test('a file the phone kept no copy of cannot wait, and says so', async () => {
  const fake = fakeDeps([]);
  const sarvam = { ...fake.deps.sarvam()!, look: async () => Promise.reject(away()) };
  const bot = await assistant({ ...fake.deps, sarvam: () => sarvam });
  await bot.send({ text: 'What is this?', files: [{ name: 'photo.jpg', size: 1, bytes: async () => new Uint8Array([1]) }] });
  expect(bot.world().threads[0]!.messages.at(-1)).toMatchObject({ failed: true, text: expect.stringContaining('could not be reached') });
  expect(bot.world().outbox).toEqual([]);
});

test('what came of a yes is done at once; telling them of it waits for a connection, as something they did not say', async () => {
  const { apps, ran } = fakeApps(() => ({ ok: true, text: '{}' }));
  const fake = fakeDeps([{ calls: [['use_app', { tool: 'GMAIL_DELETE_MESSAGE', args: { id: '7' } }]] }, 'It waits for you.', away(), 'Deleted it.'], { apps: () => apps });
  const bot = await assistant(fake.deps);
  await bot.send({ text: 'Delete the draft' });
  await bot.approve(bot.world().waiting.items[0]!.id);
  await settle();
  expect(ran).toEqual([['all', 'GMAIL_DELETE_MESSAGE', { id: '7' }]]);
  expect(bot.world().outbox).toMatchObject([{ hidden: { text: expect.stringContaining('They said yes to') } }]);
  await bot.save();
  // Kept through a restart too.
  const again = await assistant({ ...fake.deps });
  expect(again.world().outbox).toMatchObject([{ hidden: { outside: 2 } }]);
  await again.sendWaiting();
  expect(again.world().threads[0]!.messages.at(-1)!.text).toBe('Deleted it.');
  // It was not done a second time, and what it was told is not shown as said by them.
  expect(ran).toHaveLength(1);
  expect(fake.asked.at(-1)!.talk.at(-1)!.content).toContain('They said yes to');
  expect(again.world().threads[0]!.messages.filter((m) => m.from === 'you')).toHaveLength(1);
});
