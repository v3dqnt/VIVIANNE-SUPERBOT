import { curiosityOf } from './curiosity';
import { assistant } from './assistant';
import { fakeDeps } from './fakes';

test('curiosity accepts only a bounded structured question', () => {
  expect(curiosityOf('{"subject":"","question":""}')).toBeNull();
  expect(curiosityOf('What is your name?')).toBeNull();
  expect(curiosityOf(JSON.stringify({ subject: 'x', question: 'x'.repeat(351) }))).toBeNull();
  expect(curiosityOf('{"subject":" Project deadline ","question":"When is it due?"}')).toEqual({ subject: 'project deadline', question: 'When is it due?' });
});

test('a declined curiosity decision uses memory and does not run again until new conversation', async () => {
  const context = { beside: async () => ({ standing: 'Your project deadline is Friday.' }), write: async () => [], flush: async () => {} };
  const { deps, clock, asked } = fakeDeps(['Hello.', 'NOTHING', '{"subject":"","question":""}'], { memory: () => context as never, ownerName: () => 'Maya' });
  const bot = await assistant(deps);
  await bot.send({ text: 'My project deadline is Friday.' });
  clock.now += 30 * 60_000;
  await bot.tick();
  const decision = asked.find((a) => String(a.talk[0]?.content).includes('Decide whether there is one useful unanswered question'));
  expect(decision?.talk[1]?.content).toContain('Your project deadline is Friday.');
  expect(decision?.talk[1]?.content).toContain('Account display name: Maya');
  expect(bot.world().questions).toEqual([]);
  const count = asked.length;
  await bot.tick();
  expect(asked).toHaveLength(count);
});
