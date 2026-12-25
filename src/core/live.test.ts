/**
 * Against a real service, with only the model scripted. Runs when HUB_URL and HUB_TOKEN are set:
 * `viv-hub serve --db x.db --addr 127.0.0.1:8791` and `viv-hub token issue <user> --db x.db`.
 */
import { hubClient } from '../client/hub';
import { assistant } from './assistant';
import { fakeDeps, fakeDisk, type Step } from './fakes';
import { memoryClient } from './memory';
import { accountThreads } from './threads';

declare const process: { env: Record<string, string | undefined> };
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const http = require('http') as { request(url: string, options: object, on: (reply: any) => void): { on(e: string, f: (error: Error) => void): void; end(body?: string): void } };
/** The test runner's own `fetch` reaches nothing. */
const get = ((url: string, { method, headers, body }: { method?: string; headers?: object; body?: string } = {}) =>
  new Promise((done, fail) => {
    const asked = http.request(url, { method, headers }, (reply) => {
      let text = '';
      reply.on('data', (part: object) => (text += String(part)));
      reply.on('end', () => done({ ok: reply.statusCode < 300, status: reply.statusCode, json: async () => JSON.parse(text) }));
    });
    asked.on('error', fail);
    asked.end(body);
  })) as unknown as typeof fetch;
const base = process.env.HUB_URL ?? '';
const token = process.env.HUB_TOKEN ?? '';
const live = base && token ? test : test.skip;
const uuid = () => crypto.randomUUID();

async function phone(script: Step[], disk = fakeDisk()) {
  const hub = hubClient({ base, token, onRefused: () => {}, fetch: get });
  const memory = await memoryClient({ owner: 'u1', call: hub.call, disk, uuid });
  const account = accountThreads(hub.call);
  const fake = fakeDeps(script, { disk, uuid, now: Date.now, memory: () => memory, account: () => account });
  return { ...fake, hub, memory, disk, bot: await assistant(fake.deps) };
}

live('said, remembered, saved, and still there after a restart and on a second phone', async () => {
  const one = await phone([
    { calls: [['remember', { text: 'Priya is my sister', about: 'Priya', slot: 'relationship', value: 'sister' }], ['remember', { text: "Priya's birthday is May 3", about: 'Priya', slot: 'birthday', value: 'May 3' }]] },
    'Noted.',
  ]);
  await one.bot.send({ text: "My sister Priya's birthday is May 3" });
  await one.bot.sync();
  await one.memory.flush();
  const id = one.bot.world().current!;
  expect(one.bot.world().threads[0]!.messages.at(-1)).toMatchObject({ text: 'Noted.', steps: [{ failed: false }, { failed: false }], kept: true });

  const after = await phone([], one.disk);
  expect(after.bot.world().threads[0]!.messages.map((m) => m.text)).toEqual(["My sister Priya's birthday is May 3", 'Noted.']);

  const two = await phone([{ calls: [['recall', { query: "when is my sister's birthday" }]] }, 'May 3.', { calls: [['recall', { query: "when is my sister's birthday" }]] }, 'May 3.']);
  await two.bot.sync();
  expect(two.bot.world().threads.map((t) => t.id)).toContain(id);
  await two.bot.send({ text: "When is my sister's birthday?" });
  const talk = two.asked[1]!.talk;
  expect(talk.at(-1)!.content).toContain('May 3');
  expect((await two.memory.known('life')).facts.map((f) => f.source)).toEqual(expect.arrayContaining(['said']));

  // Forgotten on one, and an old copy does not bring it back.
  const fact = (await two.memory.known('life')).facts.find((f) => /May 3/.test(f.text))!;
  await two.memory.write('life', [{ do: 'forget', args: { id: fact.id } }]);
  await two.memory.write('life', [{ do: 'learn', facts: [{ text: "Priya's birthday is May 3", about: 'Priya', slot: 'birthday', value: 'May 3' }], lines: [] }]);
  expect(JSON.stringify((await two.memory.known('life')).facts)).not.toContain('May 3');
}, 60_000);

live('how long a turn waits for memory', async () => {
  const { memory } = await phone([]);
  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    const from = performance.now();
    const beside = await memory.beside({ request: 'What should I get Priya for her birthday?', history: '', thread: uuid(), begins: true });
    expect(beside).not.toBeNull();
    times.push(performance.now() - from);
  }
  times.sort((a, b) => a - b);
  console.log(`beside: middle ${times[10]!.toFixed(1)} ms, slowest ${times[19]!.toFixed(1)} ms`);
  expect(times[10]!).toBeLessThan(1000);
}, 60_000);
