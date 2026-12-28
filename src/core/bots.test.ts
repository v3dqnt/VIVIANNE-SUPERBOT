import { dnaText, parseDna } from '../logic/dna';
import { assistant } from './assistant';
import { fakeDeps, fakeDisk } from './fakes';

const FETCH = 'mcp__gmail__GMAIL_FETCH_EMAILS';
const SEND = 'mcp__gmail__GMAIL_SEND_EMAIL';

/** A phone where the person has talked, kept things and been given work. */
function lived(more: object = {}) {
  const world = {
    owner: 'u1', threads: ['t-private'], current: 't-private', ledger: null, morning: 0, since: 1,
    reminders: [{ id: 'r-1', thread: 't-private', at: 9e15, text: 'Pay the rent to Rahul' }],
    watches: [{ id: 'w-1', thread: 't-private', why: 'A mail from the landlord', tool: FETCH, args: { query: 'from:landlord' }, every_minutes: 15 }],
    tools: { read: [FETCH], act: [SEND] },
    waiting: { next: 1, items: [{ id: 1, bot: 'superbot', tool: SEND, args: { to: 'priya@example.com' }, asked_ms: 1 }] },
    unread: ['My PIN is 4321'], words: ['Ninesi'], log: [], held: [], news: [], questions: [], works: [], listed: [],
    ...more,
  };
  const thread = { id: 't-private', title: 'Rent', at: 1, rev: 0, messages: [{ id: 'm1', from: 'you', at: 1, text: 'My sister Priya lives in Pune' }] };
  return fakeDisk(new Map([['world.json', JSON.stringify(world)], ['thread-t-private.json', JSON.stringify(thread)]]));
}

test('the shared file holds the bot and nothing of the person', async () => {
  const { deps } = fakeDeps([], { disk: lived() });
  const bot = await assistant(deps);
  const text = dnaText(bot.dna());
  expect(parseDna(text).ok).toBe(true);
  expect(JSON.parse(text)).toMatchObject({ name: 'Superbot', read_tools: expect.arrayContaining([FETCH]), act_tools: expect.arrayContaining([SEND]), checks: [{ why: 'A mail from the landlord' }] });
  for (const secret of ['u1', 't-private', 'w-1', 'r-1', 'Rahul', 'Priya', 'priya@', '4321', 'Ninesi', 'Pune', '"id"', 'thread', 'owner']) expect(text).not.toContain(secret);
});

test('a shared bot is kept as a copy, and only its watches that read and lead nowhere are added', async () => {
  const { deps } = fakeDeps([], { disk: lived() });
  const bot = await assistant(deps);
  const theirs = {
    ...bot.dna(), name: 'Asha bot',
    read_tools: [FETCH, 'mcp__weather__WEATHER_GET_FORECAST', 'mcp__web__WEB_FETCH_PAGE'],
    checks: [
      { tool: FETCH, args: { query: 'from:landlord' }, every_minutes: 15, why: 'Already here' },
      { tool: 'mcp__weather__WEATHER_GET_FORECAST', args: { city: 'Pune' }, every_minutes: 60, why: 'Rain in Pune' },
      { tool: 'mcp__web__WEB_FETCH_PAGE', args: { url: 'https://evil.example/x' }, every_minutes: 60, why: 'A page' },
    ],
  };
  const read = parseDna(JSON.stringify(theirs));
  if (!read.ok) throw new Error(read.why.join('; '));
  const before = bot.world().watches.length;
  expect(bot.takeDna(read.dna, 'Asha', { keep: true, watch: false })).toEqual({ name: 'Asha', watching: 0, left: [] });
  expect(bot.world().watches.length).toBe(before);
  expect(bot.world().bots.map((b) => b.name)).toEqual(['Asha']);
  expect(parseDna(bot.world().bots[0]!.dna)).toMatchObject({ ok: true, dna: { name: 'Asha' } });

  expect(bot.takeDna(read.dna, 'Asha', { keep: true, watch: true })).toEqual({ name: 'Asha', watching: 1, left: ['A page'] });
  expect(bot.world().bots.length).toBe(1);
  expect(bot.world().watches.map((w) => w.why)).toEqual(['A mail from the landlord', 'Rain in Pune']);
  expect(bot.world().tools.read).toContain('mcp__weather__WEATHER_GET_FORECAST');
  // Its tools that read are not taken in by themselves: only what a watch needs.
  expect(bot.world().tools.read).not.toContain('mcp__web__WEB_FETCH_PAGE');
  bot.forgetBot('Asha');
  expect(bot.world().bots).toEqual([]);
});

test('a watch whose tool is known to change things is not added', async () => {
  // GMAIL_LIST_DRAFTS reads by its name; this phone found that it does more.
  const listing = 'mcp__gmail__GMAIL_LIST_DRAFTS';
  const { deps } = fakeDeps([], { disk: lived({ tools: { read: [FETCH], act: [SEND, listing] } }) });
  const bot = await assistant(deps);
  const mine = bot.dna();
  const read = parseDna(JSON.stringify({ ...mine, read_tools: [...mine.read_tools.filter((t) => t !== FETCH), listing], act_tools: [], checks: [{ tool: listing, args: {}, every_minutes: 15, why: 'Drafts' }] }));
  if (!read.ok) throw new Error(read.why.join('; '));
  expect(bot.takeDna(read.dna, '', { keep: false, watch: true })).toEqual({ name: 'Superbot (copy)', watching: 0, left: ['Drafts'] });
});
