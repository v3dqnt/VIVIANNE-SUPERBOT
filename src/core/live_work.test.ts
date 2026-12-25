/**
 * Against a real service and a real `viv work`, signed in to the same account. Runs when HUB_URL, HUB_TOKEN and
 * DESK_THREAD, the id of a conversation that computer has synced, are set.
 */
import type { Choice } from '../logic/jobs';
import { ed25519 } from '@noble/curves/ed25519';

import { botClient } from '../client/bot';
import { hubClient } from '../client/hub';
import { assistant } from './assistant';
import { syncKey } from './accountKey';
import { fakeDeps, fakeDisk } from './fakes';
import { get } from './live_fetch';
import { accountThreads } from './threads';

declare const process: { env: Record<string, string | undefined> };
const base = process.env.HUB_URL ?? '';
const token = process.env.HUB_TOKEN ?? '';
const desk = process.env.DESK_THREAD ?? '';
const live = base && token && desk ? test : test.skip;
const uuid = () => crypto.randomUUID();
const until = async (holds: () => boolean) => {
  for (let i = 0; i < 120 && !holds(); i++) await new Promise((done) => setTimeout(done, 200));
  expect(holds()).toBe(true);
};

function phone() {
  const hub = hubClient({ base, token, onRefused: () => {}, fetch: get });
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
  const me = { id: uuid(), name: 'Test phone', key: hex(ed25519.getPublicKey(seed)), sign: (words: string) => hex(ed25519.sign(new TextEncoder().encode(words), seed)) };
  const sha256 = async (bytes: Uint8Array) => crypto.subtle.digest('SHA-256', Uint8Array.from(bytes));
  return { hub, computers: botClient(hub.call, { sha256, uuid, signer: async () => me }, 500), me };
}

live('a phone nobody paired gives work, and goes on with a conversation of the computer', async () => {
  const { hub, computers, me } = phone();
  const account = accountThreads(hub.call);
  let worker: Choice | null = null;
  const { deps } = fakeDeps([{ calls: [['start_work', { title: 'Hello', task: 'Say hello' }]] }, 'On it.', 'NOTHING'], { worker: () => worker, disk: fakeDisk(), uuid, now: Date.now, computers: () => computers as never, account: () => account });
  const bot = await assistant(deps);
  // Its OpenAI address is a scripted model's, whichever of the listed ones is chosen.
  const pc = (await computers.machines()).find((m) => m.live && !m.cloud)!;
  const listed = pc.seats.find((s) => s.id === 'openai')!.models[0]!;

  worker = { seat: 'openai', model: listed.id, name: listed.name };
  await bot.send({ text: 'Say hello' });
  const mine = bot.world().current!;
  const last = (id: string) => bot.world().threads.find((t) => t.id === id)?.messages.at(-1);
  const made = () => bot.world().threads.find((t) => t.id === mine)?.messages.find((m) => m.title === 'Hello');
  await until(() => made()?.streaming === false);
  expect(made()).toMatchObject({ failed: false, text: expect.stringContaining('Say hello') });

  await bot.sync();
  await bot.open(desk);
  const thread = () => bot.world().threads.find((t) => t.id === desk)!;
  expect(thread().desktop).toMatchObject({ seat: 'openai', model: 'gpt-test', over: true });
  const before = thread().messages.length;
  const words = `Now the tests ${uuid().slice(0, 6)}`;
  await bot.send({ text: words });
  await until(() => last(desk)?.streaming === false);
  expect(last(desk)).toMatchObject({ failed: false, text: expect.stringContaining(words) });
  // The computer sends its copy. What the phone had written is in it once, and the phone's own goes.
  await until(() => {
    void bot.sync().catch(() => {});
    return thread().messages.length === before + 2 && thread().messages.every((m) => m.kept);
  });
  expect(thread().messages.filter((m) => m.text.includes(words)).map((m) => m.from)).toEqual(['you', 'bot']);

  expect((await computers.phones()).find((p) => p.here)?.id).toBe(me.id);
  await computers.forgetPhone(me.id);
  await expect(hub.call('PUT', `/v1/devices/${me.id}`, { name: 'x', key: me.key })).rejects.toMatchObject({ status: 410 });
}, 120_000);

live('a key typed on one phone is there for the next', async () => {
  const { call } = phone().hub;
  // It ends by removing the key, which would reach every device of a real account.
  if ((await syncKey(call, { owner: 'u', rev: 0, todo: '' }, null))?.key) throw new Error('This account has a key of its own. Use one made for tests.');
  const key = `test-${uuid()}`;
  const sent = (await syncKey(call, { owner: 'u', rev: 0, todo: 'send' }, key))!;
  expect((await syncKey(call, { owner: 'u', rev: 0, todo: '' }, null))!.key).toBe(key);
  await syncKey(call, { ...sent.note, todo: 'remove' }, key);
  expect((await syncKey(call, { owner: 'u', rev: 0, todo: '' }, null))!.key).toBeNull();
}, 30_000);
