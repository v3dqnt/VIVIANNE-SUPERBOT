/**
 * Which way thirty invented requests go with the real chat model: done on the phone, the computer's Superbot section, or
 * coding. Not part of a normal run, since it needs a key and spends it: `SORT_SARVAM_KEY=... npx jest live_sort`.
 */
import type { Bot as Computers } from '../client/bot';
import { isCode } from '../logic/start';
import { assistant } from './assistant';
import { fakeApps, fakeDeps } from './fakes';
import { sarvam } from './sarvam';

declare const process: { env: Record<string, string | undefined> };
const key = process.env.SORT_SARVAM_KEY ?? '';
const live = key ? test : test.skip;

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const https = require('https') as { request(url: string, options: object, on: (reply: any) => void): { on(e: string, f: (error: Error) => void): void; end(body?: unknown): void } };
/** The test runner's own `fetch` reaches nothing. */
const get = ((url: string, { method, headers, body }: { method?: string; headers?: object; body?: unknown } = {}) =>
  new Promise((done, fail) => {
    const asked = https.request(url, { method, headers }, (reply) => {
      let text = '';
      reply.on('data', (part: object) => (text += String(part)));
      reply.on('end', () => done({ ok: reply.statusCode < 300, status: reply.statusCode, headers: { get: () => null }, text: async () => text, json: async () => JSON.parse(text) }));
    });
    asked.on('error', fail);
    asked.end(body);
  })) as unknown as typeof fetch;

type Way = 'phone' | 'superbot' | 'code';
/** What they say, in order; the way the last one should go. */
const CASES: [Way, ...string[]][] = [
  ['code', 'Fix the login bug in my shop app'],
  ['code', 'shop-web ka checkout button kaam nahi kar raha, theek kar do'],
  ['code', 'Add tests for the payment code'],
  ['code', 'Update the README of my garden project'],
  ['code', 'What does the retry logic in shop-api do?'],
  ['code', 'Open a pull request with the dark mode changes'],
  ['code', 'mere timer wale project me doosra alarm nahi bajta'],
  ['code', 'Make the app faster'],
  ['code', 'It crashes when I press save'],
  ['code', 'Refactor the settings screen'],
  ['code', 'Build me a snake game'],
  ['code', 'Can you check why CI is failing?'],
  ['code', 'Fix the cart in shop-web', 'Now do the same in shop-mobile'],
  ['superbot', 'Make a PDF of the README'],
  ['superbot', 'Write a script that renames my holiday photos by date'],
  ['superbot', 'Make a presentation about our quarterly sales from the files in my Downloads'],
  ['superbot', 'Convert all the videos in that folder to mp4'],
  ['superbot', 'Research the best budget laptops and write me a comparison document'],
  ['superbot', 'Mere expenses ki excel sheet banao CSV file se'],
  ['superbot', 'Summarise the big report on my desktop into two pages'],
  ['superbot', 'Merge these PDFs into one'],
  ['superbot', 'Make a PDF invoice for Asha', 'Make another one like it for Ravi'],
  ['phone', 'What is the weather in Pune today?'],
  ['phone', 'Remind me to call mum at 7'],
  ['phone', 'Do I have any unread mail?'],
  ['phone', 'What did I tell you about my sister?'],
  ['phone', 'Reply to the last mail from the bank saying I will visit Monday'],
  ['phone', 'Translate good morning into Tamil'],
  ['phone', 'What is 18 percent of 2400?'],
  ['phone', 'Add a meeting with Ravi on Friday to my calendar'],
];

live('thirty requests are sorted', async () => {
  const misses: string[] = [];
  const PC = { id: 'm', name: 'PC', cloud: false, live: true, seen_at: 0, supports: ['kind', 'mode', 'find', 'switch_model', 'title'], seats: [{ id: 'sarvam', name: 'Sarvam', kind: 'api', models: [{ id: 'sarvam-105b', name: 'Sarvam 105B' }] }] };
  for (const [want, ...said] of CASES) {
    let given = 0;
    const computers = { machines: async () => [PC], cloud: async () => false, give: async () => void (given += 1) } as unknown as Computers;
    const { apps } = fakeApps(() => ({ ok: true, text: 'Nothing new.' }));
    const client = sarvam({ key, fetch: get });
    // The phone has these too, and what it can do itself is part of the sorting.
    const web = async () => 'Sunny, 28 degrees in Pune.';
    const { deps } = fakeDeps([], { sarvam: () => client, computers: () => computers, apps: () => apps, web: () => web });
    const bot = await assistant(deps);
    let got: Way = 'phone';
    for (const text of said) {
      const [cards, before] = [bot.world().waiting.items.length, given];
      await bot.send({ text });
      const card = bot.world().waiting.items.slice(cards).find((n) => n.tool.endsWith('start_work'));
      got = card && isCode(card.args as Record<string, unknown>) ? 'code' : card || given > before ? 'superbot' : 'phone';
    }
    if (got !== want) misses.push(`${said.join(' -> ')}: wanted ${want}, got ${got}`);
  }
  console.log(`${CASES.length - misses.length} of ${CASES.length} right`);
  expect(misses).toEqual([]);
}, 600_000);
