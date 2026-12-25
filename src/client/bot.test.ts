/// <reference types="node" />
import { createHash, createHmac } from 'node:crypto';

import type { JobEvent, Order } from '../logic/jobs';
import { botClient } from './bot';
import { HubError } from './hub';
import type { Message } from './types';

const CODE = '0123456789ABCDEFGHJKMNPQRS';
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const mac = (words: string) => createHmac('sha256', CODE).update(words).digest('hex');
const choice = { seat: 'openai', model: 'gpt', name: 'GPT' };

/** The service, as far as one job goes. */
function service(code: string | null = CODE) {
  const events: JobEvent[] = [];
  const parts = new Map<string, string>();
  const at = { status: 'uploading', error: '', written: '', mac: '', answers: [] as unknown[], down: 0, reads: 0 };
  const job = () => ({ id: (JSON.parse(at.written) as Order).id, chat: 'c', status: at.status, error: at.error, worker: 'w', created_at: 1, updated_at: 2 });
  const call = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    if (at.down > 0) {
      at.down -= 1;
      throw new HubError('The service could not be reached.', 0);
    }
    const sent = body as Record<string, string>;
    if (path === '/v1/workers') return { workers: [{ id: 'w', name: 'PC', cloud: false, live: true, seen_at: 0, seats: [] }] };
    if (path === '/v1/jobs' && method === 'POST') {
      Object.assign(at, { written: sent.order, mac: sent.mac });
      return job();
    }
    if (path === '/v1/jobs') return { jobs: at.written ? [job()] : [] };
    if (path.includes('/parts/')) {
      const key = path.split('/parts/')[1]!;
      if (method === 'PUT') parts.set(key, sent.body!);
      return { body: parts.get(key) };
    }
    if (path.endsWith('/submit')) at.status = 'running';
    else if (path.endsWith('/answer')) at.answers.push(body);
    else {
      at.reads += 1;
      const after = Number(path.split('after=')[1]);
      return { ...job(), order: at.written, events: events.filter((e) => e.seq > after) };
    }
    return {};
  };
  let n = 0;
  const phone = {
    sha256: async (bytes: Uint8Array) => new Uint8Array(createHash('sha256').update(bytes).digest()).buffer,
    uuid: () => `id-${++n}`,
    code: { load: async () => code, save: async () => {}, forget: async () => {} },
  };
  const say = (kind: string, body: unknown) => events.push({ seq: events.length + 1, kind, body });
  return { bot: botClient(call as never, phone, 1), at, parts, say };
}

const until = async (ready: () => boolean) => {
  while (!ready()) await new Promise((done) => setTimeout(done, 1));
};

test('a message with a file goes signed, is followed to its end, and its finished file comes back whole', async () => {
  const { bot, at, parts, say } = service();
  let shown: Partial<Message> = {};
  const file = new Uint8Array(1024 * 1024 + 5).fill(7);
  const over = bot.send({ text: 'Do it', files: [{ name: 'a.bin', size: file.length, bytes: async () => file }], choice }, (now) => (shown = { ...shown, ...now }));
  await until(() => at.status === 'running');
  expect(at.mac).toBe(mac(`viv-job\n${at.written}`));
  expect(JSON.parse(at.written)).toMatchObject({ text: 'Do it', seat: 'openai', model: 'gpt', files: [{ name: 'a.bin', size: file.length, sha256: sha(file) }] });
  expect([...parts.keys()]).toEqual(['in/0/0', 'in/0/1']);

  const ask = { ask: 'q1', title: 'shell rm x', detail: 'rm x', always: 'shell' };
  say('ask', ask);
  await until(() => shown.doing === 'Waiting for your answer');
  const [question] = await bot.approvals();
  expect(question).toMatchObject({ kind: 'job', ask, for: 'Do it', where: 'PC' });
  await bot.decide(question!.id, 'allow');
  expect(at.answers).toEqual([{ ask: 'q1', say: 'allow', mac: mac(`viv-answer\n${shown.job}\nq1\nallow\nshell rm x\nrm x\nshell`) }]);
  say('answer', at.answers[0]);

  // Losing the connection for a moment is said, and does not end it.
  at.down = 1;
  await until(() => shown.doing?.startsWith('Not connected') === true);
  parts.set('out/0/0', Buffer.from('done').toString('base64'));
  say('text', { text: 'Here.' });
  say('file', { index: 0, name: 'b.txt', size: 4, sha256: sha('done') });
  at.status = 'done';
  await over;
  expect(shown).toMatchObject({ text: 'Here.', streaming: false, failed: false, doing: undefined });
  const [sent] = shown.files!;
  expect(Buffer.from(await bot.fetchFile(shown.job!, sent!)).toString()).toBe('done');
  await expect(bot.fetchFile(shown.job!, { ...sent!, sha256: sha('other') })).rejects.toThrow('whole');
  await expect(bot.decide(question!.id, 'allow')).rejects.toThrow('no longer open');

  // Opened again later: the same two messages, and an ended job is not read twice.
  const { reads } = at;
  expect((await bot.history()).map((m) => [m.from, m.text])).toEqual([['you', 'Do it'], ['bot', 'Here.']]);
  expect(at.reads).toBe(reads);
});

test('a phone without the code sends nothing, and why a job failed is shown', async () => {
  const none = service(null);
  await expect(none.bot.send({ text: 'x', choice }, () => {})).rejects.toThrow('not paired');
  expect(none.at.written).toBe('');
  await expect(none.bot.send({ text: 'x' }, () => {})).rejects.toThrow('Choose a model');

  const { bot, at } = service();
  let shown: Partial<Message> = {};
  const over = bot.send({ text: 'x', choice }, (now) => (shown = { ...shown, ...now }));
  await until(() => at.status === 'running');
  Object.assign(at, { status: 'failed', error: 'This computer is not paired.' });
  await over;
  expect(shown).toMatchObject({ failed: true, text: 'This computer is not paired.' });
});

test('a connection lost while a file goes is tried again, and one that stays lost leaves no job behind', async () => {
  const file = { name: 'a.txt', size: 2, bytes: async () => new Uint8Array([1, 2]) };
  const short = service();
  short.at.down = 2;
  const over = short.bot.send({ text: 'x', files: [file], choice }, () => {});
  await until(() => short.at.status === 'running');
  short.at.status = 'done';
  await over;

  const long = service();
  long.at.down = 100;
  let job: string | undefined;
  await expect(long.bot.send({ text: 'x', files: [file], choice }, (now) => (job = now.job ?? job))).rejects.toThrow('could not be reached');
  expect(job).toBeUndefined();
  expect(long.at.status).toBe('uploading');
});
