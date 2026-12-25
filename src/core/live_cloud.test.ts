/** Against a real service that can rent machines, with no computer of the account on. Runs when HUB_URL and HUB_CLOUD_TOKEN are set. */
import { ed25519 } from '@noble/curves/ed25519';

import { botClient } from '../client/bot';
import { hubClient } from '../client/hub';
import { syncKey } from './accountKey';
import { assistant } from './assistant';
import { fakeDeps, fakeDisk } from './fakes';
import { get } from './live_fetch';

declare const process: { env: Record<string, string | undefined> };
const base = process.env.HUB_URL ?? '';
const token = process.env.HUB_CLOUD_TOKEN ?? '';
const live = base && token ? test : test.skip;
const uuid = () => crypto.randomUUID();

live('with every computer off, a cloud machine is started, does the work and answers', async () => {
  const { call } = hubClient({ base, token, onRefused: () => {}, fetch: get });
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
  const me = { id: uuid(), name: 'Test phone', key: hex(ed25519.getPublicKey(seed)), sign: (words: string) => hex(ed25519.sign(new TextEncoder().encode(words), seed)) };
  const computers = botClient(call, { sha256: async (bytes) => crypto.subtle.digest('SHA-256', Uint8Array.from(bytes)), uuid, signer: async () => me }, 1000);
  await syncKey(call, { owner: 'u', rev: 0, todo: 'send' }, `test-${uuid()}`);
  expect(await computers.cloud()).toBe(true);

  const { deps } = fakeDeps([{ calls: [['start_work', { title: 'Hello', task: 'Say hello' }]] }, 'It is on its way.', 'NOTHING'], {
    disk: fakeDisk(), uuid, now: Date.now, computers: () => computers as never, brain: () => 'gpt-test',
  });
  const bot = await assistant(deps);
  await bot.send({ text: 'Have it say hello' });
  const said = new Set<string>();
  const all = () => bot.world().threads.flatMap((t) => t.messages);
  const done = () => all().find((m) => m.job && !m.streaming);
  for (let i = 0; i < 400 && !done(); i++) {
    for (const m of all()) if (m.doing) said.add(m.doing);
    await new Promise((wait) => setTimeout(wait, 200));
  }
  expect([...said]).toContain('Starting a machine in the cloud');
  expect(done()).toMatchObject({ failed: false, text: expect.stringMatching(/hello/i) });
  await call('POST', '/v1/cloud/sleep').catch(() => {});
  await computers.forgetPhone(me.id);
}, 90_000);
