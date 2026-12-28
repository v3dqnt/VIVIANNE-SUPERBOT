import { gzipSync, strToU8 } from 'fflate';

import { HubError } from '../client/hub';
import type { Message } from '../client/types';
import { unpack } from '../logic/conversation';
import { assistant } from './assistant';
import { openDesk } from './desk';
import { fakeDeps, fakeDisk } from './fakes';
import { memoryClient } from './memory';
import { accountThreads, type Call, unsent } from './threads';
import { MOST_MESSAGES } from './world';

/** The service's rules for conversations and memory, as far as a phone meets them. */
function service() {
  const threads = new Map<string, { rev: number; title: string; body: string; deleted?: boolean; updated_at: number }>();
  const lists = new Map<string, unknown>();
  const at = { down: 0, loseReply: 0, status: 0, posts: [] as { id: string; deeds: { do: string }[] }[] };
  const call = (async (method: string, path: string, body?: unknown) => {
    if (at.down > 0) { at.down -= 1; throw new HubError('offline', 0); }
    if (at.status) throw new HubError('no', at.status);
    const lost = <T>(value: T) => { if (at.loseReply > 0) { at.loseReply -= 1; throw new HubError('offline', 0); } return value; };
    if (path.startsWith('/v1/memory/')) {
      const sent = body as { id: string; deeds: { do: string }[] };
      at.posts.push(sent);
      if (!lists.has(sent.id)) lists.set(sent.id, sent.deeds.map((d) => ({ text: `did ${d.do}` })));
      return lost({ rev: 1, replies: lists.get(sent.id) });
    }
    if (path === '/v1/threads') return { threads: [...threads].map(([id, t]) => ({ id, ...t, deleted: !!t.deleted })) };
    const id = path.split('/').pop()!;
    const had = threads.get(id);
    if (method === 'GET') { if (!had || had.deleted) throw new HubError('none', 404); return had; }
    if (method === 'DELETE') { had!.deleted = true; return {}; }
    const { base_rev: base, title, body: text } = body as { base_rev: number; title: string; body: string };
    if (had?.deleted) throw new HubError('deleted', 410);
    if (had && had.body === text) return lost({ rev: had.rev });
    if ((had?.rev ?? 0) !== base) throw new HubError('stale', 409);
    threads.set(id, { rev: base + 1, title, body: text, updated_at: base + 1 });
    return lost({ rev: base + 1 });
  }) as Call;
  const doc = (id: string) => JSON.parse(unpack(threads.get(id)!.body)) as { history: Record<string, unknown>[]; [key: string]: unknown };
  const put = (id: string, value: object, rev = (threads.get(id)?.rev ?? 0) + 1) =>
    void threads.set(id, { rev, title: 'T', updated_at: rev, body: btoa(String.fromCharCode(...gzipSync(strToU8(JSON.stringify(value))))) });
  return { call, threads, at, doc, put };
}

const texts = (messages: Message[]) => messages.map((m) => m.text);

test('over a page of offline messages survives restart and reaches the account', async () => {
  const hub = service();
  const disk = fakeDisk();
  const { deps } = fakeDeps([], { disk });
  const offline = await openDesk(deps);
  const id = offline.here();
  for (let i = 0; i <= MOST_MESSAGES; i++) offline.say(id, `offline ${i}`, { from: 'you' });
  await offline.close();

  const bot = await assistant({ ...deps, account: () => accountThreads(hub.call) });
  expect(unsent(bot.world().threads.find((t) => t.id === id)!)).toHaveLength(MOST_MESSAGES + 1);
  await bot.sync();
  expect(hub.doc(id).history).toHaveLength(MOST_MESSAGES + 1);
  expect(hub.doc(id).history[0]?.text).toBe('offline 0');
  expect(bot.world().threads.find((t) => t.id === id)?.messages).toHaveLength(MOST_MESSAGES);
});

test('a full offline memory queue rejects new work and preserves its oldest item', async () => {
  const files = new Map<string, string>();
  const lists = Array.from({ length: 1000 }, (_, i) => ({ id: `pending-${i}`, part: 'life', deeds: [] }));
  files.set('memory-queue.json', JSON.stringify({ owner: 'u1', lists }));
  const memory = await memoryClient({
    owner: 'u1',
    disk: fakeDisk(files),
    uuid: () => 'next-item',
    call: async () => { throw new HubError('offline', 0); },
  });
  const result = await memory.write('life', [{ do: 'note', thread: 't', asked: 'a', result: 'b' }]);
  expect(result).toEqual([{ failed: true, text: expect.stringContaining('queue is full') }]);
  expect(JSON.parse(files.get('memory-queue.json')!).lists).toEqual(lists);
});

async function phone(hub: ReturnType<typeof service>, script: string[]) {
  const account = accountThreads(hub.call);
  const fake = fakeDeps(script, { account: () => account });
  return { ...fake, bot: await assistant(fake.deps) };
}

test('what is said here goes to the account in the form the desktop keeps', async () => {
  const hub = service();
  const { bot } = await phone(hub, ['Hello.']);
  await bot.send({ text: 'Hi there' });
  await bot.sync();
  const id = bot.world().current!;
  expect(hub.doc(id)).toMatchObject({
    id, workspace: '', title: 'Hi there', title_source: 'auto', provider: 'sarvam', model: '', mode: 'ask',
    history: [{ role: 'user', text: 'Hi there' }, { role: 'assistant', text: 'Hello.' }],
  });
  expect(Number.isInteger(hub.doc(id).updated_at)).toBe(true);
  // Nothing new: nothing is sent again.
  const { rev } = hub.threads.get(id)!;
  await bot.sync();
  expect(hub.threads.get(id)!.rev).toBe(rev);
});

test('a computer’s conversation is read here, goes on here, and keeps everything the computer had in it', async () => {
  const hub = service();
  const history = [
    { role: 'user', text: 'clock', at: 1, context: { kind: 'clock' } }, { role: 'user', text: 'Fix it', at: 2 },
    { role: 'assistant', text: '', at: 3, tool_calls: [{ id: 'c', name: 'shell', args: {} }] }, { role: 'tool', text: 'ok', at: 4, tool_call_id: 'c' }, { role: 'assistant', text: 'Fixed.', at: 5 },
  ];
  hub.put('t-1', { id: 't-1', title: 'T', workspace: '', provider: 'anthropic', model: 'x', parent: { thread: 'a', turn: 1 }, history });
  const { bot } = await phone(hub, ['The date test.']);
  await bot.sync();
  await bot.open('t-1');
  expect(texts(bot.world().threads[0]!.messages)).toEqual(['Fix it', 'Fixed.']);
  await bot.send({ text: 'What was wrong?' });
  await bot.sync();
  const doc = hub.doc('t-1');
  expect(doc.history.slice(0, 5)).toEqual(history);
  expect(doc.history.slice(5)).toMatchObject([{ role: 'user', text: 'What was wrong?' }, { role: 'assistant', text: 'The date test.' }]);
  expect(doc).toMatchObject({ provider: 'anthropic', parent: { thread: 'a', turn: 1 } });
});

test('when a computer wrote meanwhile, both are kept, once', async () => {
  const hub = service();
  const { bot } = await phone(hub, ['One.', 'Two.']);
  await bot.send({ text: 'A' });
  await bot.sync();
  const id = bot.world().current!;
  const doc = hub.doc(id);
  hub.put(id, { ...doc, history: [...doc.history, { role: 'user', text: 'From the PC', at: 9 }] });
  hub.at.loseReply = 1;
  await bot.send({ text: 'B' });
  await bot.sync().catch(() => {});
  await bot.sync();
  await bot.sync();
  expect(hub.doc(id).history.map((h) => h.text)).toEqual(['A', 'One.', 'From the PC', 'B', 'Two.']);
  expect(texts(bot.world().threads[0]!.messages)).toEqual(['A', 'One.', 'From the PC', 'B', 'Two.']);
});

test('deleted on another device: gone here, unless something here was not sent', async () => {
  const hub = service();
  const { bot } = await phone(hub, ['One.']);
  await bot.send({ text: 'A' });
  await bot.sync();
  hub.threads.get(bot.world().current!)!.deleted = true;
  await bot.sync();
  expect(bot.world()).toMatchObject({ threads: [], current: null });
});

test('what memory is told is done once, whatever the connection does', async () => {
  const hub = service();
  const disk = fakeDisk();
  let n = 0;
  const make = () => memoryClient({ owner: 'u1', call: hub.call, disk, uuid: () => `list-${++n}-aaaa` });
  const memory = await make();
  const heard = { lines: ['Priya is my sister'], answered: [] };
  hub.at.down = 9;
  expect(await memory.write('life', [{ do: 'remember', args: { text: 'x' }, heard }])).toBeNull();
  expect(memory.waiting()).toBe(1);
  // The app is closed and opened, the first answer is lost on the way, and the same list goes again.
  hub.at.down = 0;
  hub.at.loseReply = 1;
  const again = await make();
  await again.flush();
  await again.flush();
  expect(again.waiting()).toBe(0);
  expect(hub.at.posts.map((p) => p.id)).toEqual(['list-1-aaaa', 'list-1-aaaa']);
  expect(JSON.stringify(hub.at.posts[0])).toBe(JSON.stringify(hub.at.posts[1]));
  expect(await again.write('life', [{ do: 'forget', args: { id: 'f' } }])).toEqual([{ text: 'did forget' }]);
});

test('a list the service will never take does not hold up the rest, and one without memory yet keeps waiting', async () => {
  const hub = service();
  const memory = await memoryClient({ owner: 'u1', call: hub.call, disk: fakeDisk(), uuid: () => 'list-aaaa' });
  hub.at.status = 404;
  await memory.write('life', [{ do: 'note', thread: 't', asked: 'a', result: 'b' }]);
  expect([memory.waiting(), memory.trouble()]).toEqual([1, 'missing']);
  hub.at.status = 413;
  await memory.flush();
  expect([memory.waiting(), memory.trouble()]).toEqual([0, 'full']);
  hub.at.status = 0;
  expect(await memory.beside({ request: 'x', history: '', thread: 't', begins: true })).toEqual({ text: 'did beside' });
});
