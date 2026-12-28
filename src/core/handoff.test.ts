import type { Bot as Computers } from '../client/bot';
import { assistant } from './assistant';
import { fakeDeps, type Step } from './fakes';
import type { Tell } from '../client/types';
import { handed } from './turns';

const ROUNDS = 'it took more steps than the phone takes in one turn';
const last = (bot: Awaited<ReturnType<typeof assistant>>) => bot.world().threads.find((t) => t.id === bot.world().current)!.messages.at(-1)!;
/** Every round asks for a tool, until the phone stops offering them. */
const busy = (): Step[] => [...Array.from({ length: 10 }, (): Step => ({ calls: [['stop_keeping', { id: 'none' }]] })), 'I got as far as the first half.'];

test('a turn that runs out of steps offers the rest to a cloud machine, on a card', async () => {
  const { deps, asked } = fakeDeps(busy(), { computers: () => ({}) as Computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Go through all my invoices' });
  // The last request offers no tools, as before.
  expect(asked.at(-1)!.tools).toEqual([]);
  expect(last(bot).text).toBe(`I got as far as the first half.\n\n${handed(ROUNDS)}`);
  const [card] = bot.world().waiting.items;
  expect(bot.world().waiting.items).toHaveLength(1);
  expect(card).toMatchObject({ tool: 'mcp__superbot__start_work', why: `Too much for the phone, since ${ROUNDS}. Hand it on to finish: Go through all my invoices`, args: { title: 'Go through all my invoices', place: 'cloud', because: ROUNDS } });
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

test('a turn that reads too much stops early, says how far it got, and offers the rest', async () => {
  const web = jest.fn(async () => 'invoice line\n'.repeat(6000));
  const { deps, asked } = fakeDeps([{ calls: [['web_search', { query: 'invoices' }]] }, 'I read the first 6000 lines.'], { computers: () => ({}) as Computers, web: () => web as never });
  const bot = await assistant(deps);
  await bot.send({ text: 'Total every invoice on the page' });
  const why = 'what it read is more than the phone holds in one turn';
  // Two requests, not ten: the second offers no tools and is told why.
  expect(asked).toHaveLength(2);
  expect(asked[1]!.tools).toEqual([]);
  expect(String(asked[1]!.talk.at(-1)!.content)).toContain(`The phone stops this turn here: ${why}.`);
  expect(last(bot).text).toBe(`I read the first 6000 lines.\n\n${handed(why)}`);
  expect(bot.world().waiting.items[0]).toMatchObject({ tool: 'mcp__superbot__start_work', args: { place: 'cloud', because: why } });
  expect(bot.world().log[0]).toMatchObject({ title: 'Offered to hand on', detail: `Total every invoice on the page: ${why}.` });
});

test('a turn that needs code run stops after that step', async () => {
  const { deps, asked } = fakeDeps([{ calls: [['run_code', { code: 'print(1)' }]] }, 'This needs code to be run.'], { computers: () => ({}) as Computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Plot my spending' });
  expect(asked).toHaveLength(2);
  expect(last(bot).text).toContain(handed('it needs code to be run'));
});

test('without computers a heavy turn goes on as before', async () => {
  const web = jest.fn(async () => 'x'.repeat(70_000));
  const { deps, asked } = fakeDeps([{ calls: [['web_search', { query: 'a' }]] }, 'Done reading.'], { web: () => web as never });
  const bot = await assistant(deps);
  await bot.send({ text: 'Read it' });
  expect(asked[1]!.tools).not.toEqual([]);
  expect(last(bot).text).toBe('Done reading.');
});

test('on their yes, the rest goes on elsewhere, and its result comes back into the same conversation, marked', async () => {
  let tell!: Tell;
  let end!: () => void;
  const give = jest.fn((_order: object, t: Tell) => { tell = t; return new Promise<void>((done) => (end = done)); });
  const machines = [{ id: 'm', name: 'PC', cloud: false, live: false, seen_at: 0, seats: [] }];
  const computers = { machines: async () => machines, cloud: async () => true, give, follow: jest.fn() } as unknown as Computers;
  const { deps } = fakeDeps([{ calls: [['run_code', { code: 'x' }]] }, 'It needs code.', 'NOTHING'], { computers: () => computers });
  const bot = await assistant(deps);
  await bot.send({ text: 'Plot my spending' });
  const thread = bot.world().current;
  await bot.approve(bot.world().waiting.items[0]!.id);
  expect(give.mock.calls[0]![0]).toMatchObject({ chat: thread, choice: { seat: 'sarvam' } });
  expect((give.mock.calls[0]![0] as { text: string }).text).toContain('They asked: Plot my spending');
  const [work] = bot.world().works;
  expect(work).toMatchObject({ thread, handed: 'it needs code to be run' });
  expect(bot.world().log[0]).toMatchObject({ title: 'Handed on from the phone', detail: 'Plot my spending: it needs code to be run. Its result comes back in the same conversation.' });
  tell({ job: 'j1', on: 'Sarvam, in the cloud' });
  tell({ text: 'Here is the chart of your spending.', failed: false });
  end();
  await new Promise((done) => setTimeout(done, 5));
  const result = bot.world().threads.find((t) => t.id === thread)!.messages.at(-1)!;
  expect(result).toMatchObject({ text: 'Here is the chart of your spending.', title: 'Plot my spending, handed on from the phone' });
  expect(bot.world().log.some((e) => e.detail === 'Finished what the phone handed on, on Sarvam, in the cloud.')).toBe(true);
});
