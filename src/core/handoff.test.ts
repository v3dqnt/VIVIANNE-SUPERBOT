import type { Bot as Computers } from '../client/bot';
import { assistant } from './assistant';
import { fakeDeps, type Step } from './fakes';
import { HANDED } from './turns';

const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;
/** Every round asks for a tool, until the phone stops offering them. */
const busy = (): Step[] => [...Array.from({ length: 10 }, (): Step => ({ calls: [['stop_keeping', { id: 'none' }]] })), 'I got as far as the first half.'];

test('a turn that runs out of steps offers the rest to a cloud machine, on a card', async () => {
  const { deps, asked } = fakeDeps(busy(), { computers: () => ({}) as Computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Go through all my invoices' });
  // The last request offers no tools, as before.
  expect(asked.at(-1)!.tools).toEqual([]);
  expect(last(bot).text).toBe(`I got as far as the first half.\n\n${HANDED}`);
  const [card] = bot.world().waiting.items;
  expect(bot.world().waiting.items).toHaveLength(1);
  expect(card).toMatchObject({ tool: 'mcp__superbot__start_work', why: 'It got too long for the phone. Hand it on to finish: Go through all my invoices', args: { title: 'Go through all my invoices', place: 'cloud' } });
  const { task } = card!.args as { task: string };
  expect(task).toContain('They asked: Go through all my invoices');
  expect(task).toContain('Done so far on the phone: Stop;');
  // Nothing was given to a computer before the yes.
  expect(bot.world().works).toEqual([]);
});

test('with no computers it ends as before', async () => {
  const { deps } = fakeDeps(busy());
  const bot = await assistant(deps);
  await bot.send({ text: 'Go through all my invoices' });
  expect(last(bot).text).toBe('I got as far as the first half.');
  expect(bot.world().waiting.items).toEqual([]);
});

test('a turn that ends in time offers nothing', async () => {
  const { deps } = fakeDeps([{ calls: [['stop_keeping', { id: 'none' }]] }, 'Nothing to stop.'], { computers: () => ({}) as Computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Stop it' });
  expect(last(bot).text).toBe('Nothing to stop.');
  expect(bot.world().waiting.items).toEqual([]);
});
