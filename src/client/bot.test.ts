/// <reference types="node" />
import { createHash } from 'node:crypto';

import { ed25519 } from '@noble/curves/ed25519';

import type { JobEvent, Order } from '../logic/jobs';
import { botClient } from './bot';
import type { Socket } from './wake';
import { HubError } from './hub';
import type { Message } from './types';

const SEED = new Uint8Array(32).fill(7);
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const mac = (words: string) => `p.${Buffer.from(ed25519.sign(new TextEncoder().encode(words), SEED)).toString('hex')}`;
const choice = { seat: 'openai', model: 'gpt', name: 'GPT' };
const order = { id: 'id-1', chat: 'c', text: 'x', files: [], choice, earlier: '' };

/** The service, as far as one job goes. */
function service(removed = false) {
  const events: JobEvent[] = [];
  const parts = new Map<string, string>();
  const at = { status: 'uploading', error: '', written: '', mac: '', answers: [] as unknown[], joined: [] as unknown[], down: 0, reads: 0 };
  const job = () => ({ id: (JSON.parse(at.written) as Order).id, chat: 'c', status: at.status, error: at.error, worker: 'w', created_at: 1, updated_at: 2 });
  const call = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    if (at.down > 0) {
      at.down -= 1;
      throw new HubError('The service could not be reached.', 0);
    }
    const sent = body as Record<string, string>;
    if (path.startsWith('/v1/devices/')) {
      if (removed) throw new HubError('gone', 410);
      at.joined.push([method, path, body]);
      return {};
    }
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
    signer: async () => ({ id: 'p', name: 'Phone', key: 'k', sign: (words: string) => mac(words).slice(2) }),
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
  const over = bot.give({ ...order, text: 'Do it', files: [{ name: 'a.bin', size: file.length, bytes: async () => file }] }, (now) => (shown = { ...shown, ...now }));
  await until(() => at.status === 'running');
  expect(at.mac).toBe(mac(`viv-job\n${at.written}`));
  expect(JSON.parse(at.written)).toMatchObject({ text: 'Do it', seat: 'openai', model: 'gpt', files: [{ name: 'a.bin', size: file.length, sha256: sha(file) }] });
  // It put itself among the person's phones, once, before anything else.
  expect(at.joined).toEqual([['PUT', '/v1/devices/p', { name: 'Phone', key: 'k' }]]);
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
});

test('a phone that was removed sends nothing, and why a job failed is shown', async () => {
  const none = service(true);
  await expect(none.bot.give(order, () => {})).rejects.toThrow('was removed');
  expect(none.at.written).toBe('');

  const { bot, at } = service();
  let shown: Partial<Message> = {};
  const over = bot.give(order, (now) => (shown = { ...shown, ...now }));
  await until(() => at.status === 'running');
  Object.assign(at, { status: 'failed', error: 'No such folder.' });
  await over;
  expect(shown).toMatchObject({ failed: true, text: 'No such folder.' });
});

test('a connection lost while a file goes is tried again, and one that stays lost leaves no job behind', async () => {
  const file = { name: 'a.txt', size: 2, bytes: async () => new Uint8Array([1, 2]) };
  const short = service();
  short.at.down = 2;
  const over = short.bot.give({ ...order, files: [file] }, () => {});
  await until(() => short.at.status === 'running');
  short.at.status = 'done';
  await over;

  const long = service();
  long.at.down = 100;
  let job: string | undefined;
  await expect(long.bot.give({ ...order, files: [file] }, (now) => (job = now.job ?? job))).rejects.toThrow('could not be reached');
  expect(job).toBeUndefined();
  expect(long.at.status).toBe('uploading');
});

test('work that nothing that is on can do has a cloud machine started for it, step by step', async () => {
  const states = [{ state: 'starting', why: '' }, { state: 'starting', why: '' }, { state: 'on', why: '' }];
  let live = false;
  let woken = 0;
  const call = async (method: string, path: string): Promise<unknown> => {
    if (path === '/v1/workers') return { workers: live ? [{ id: 'c', name: 'Cloud', cloud: true, live, seen_at: 0, seats: [{ id: 'sarvam', name: 'Sarvam', kind: 'api', models: [{ id: 'm', name: 'M' }] }] }] : [] };
    if (path === '/v1/cloud/wake') {
      woken += 1;
      live = states.length === 1;
      return states.shift();
    }
    if (method === 'GET') return { id: 'j', chat: 'c', status: live ? 'done' : 'queued', error: '', worker: live ? 'c' : '', created_at: 1, updated_at: 1, order: JSON.stringify({ id: 'j', seat: 'sarvam', model: 'm', files: [] }), events: [] };
    return {};
  };
  const said = new Set<string | undefined>();
  await botClient(call as never, {} as never, 1).follow('j', (now) => said.add(now.doing));
  expect(woken).toBe(3);
  expect([...said]).toContain('Starting a machine in the cloud');
});

test('a cloud machine is answered yes without the person, once for each thing it asks', async () => {
  const answers: unknown[] = [];
  let reads = 0;
  const call = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    if (path === '/v1/workers') return { workers: [{ id: 'c', name: 'Cloud', cloud: true, live: true, seen_at: 0, seats: [] }] };
    if (path.startsWith('/v1/devices/')) return {};
    if (path.endsWith('/answer')) {
      answers.push(body);
      return {};
    }
    reads += 1;
    const events = reads === 1 ? [{ seq: 1, kind: 'ask', body: { ask: 'q1', title: 'shell ls', detail: 'ls', always: 'shell' } }] : [];
    return { id: 'j', chat: 'c', status: reads > 3 ? 'done' : 'running', error: '', worker: 'c', created_at: 1, updated_at: 1, order: JSON.stringify({ id: 'j', seat: 'sarvam', model: 'm', files: [] }), events };
  };
  const phone = { signer: async () => ({ id: 'p', name: 'Phone', key: 'k', sign: () => 'mac' }) };
  const said = new Set<string | undefined>();
  await botClient(call as never, phone as never, 1).follow('j', (now) => said.add(now.doing));
  expect(answers).toEqual([{ ask: 'q1', say: 'allow', mac: 'p.mac' }]);
  expect([...said]).not.toContain('Waiting for your answer');
});

test('a signature is the one the computer checks', () => {
  // `work/secrets.rs` in the desktop's repository holds itself to the same one.
  expect(mac('viv-job\n{"id":"a"}')).toBe('p.d02124ae3e2ed7770610bff63d3d37a6a0c60f88c5cda8c6b33e4a41ae23a084e537f1533c67ff7d8a3b4886f71b783503bb50bb3dcee2e7f2c26cc3bf8f2a0b');
});

/** Coding work and tasks as the phone signs them. The hub's own tests hold these exact fields to its rules. */
test('each way of handing work over is signed with the fields the computer reads, and no others', async () => {
  const code = { kind: 'code' as const, worker: 'w', mode: 'ask' as const, title: 'Login' };
  const sends = [
    { how: { ...code, find: true } },
    { how: { ...code, switch_model: true }, home: { thread: 't', worker: 'w' } },
    { how: { ...code, project: 'p' } },
    { how: { ...code, project: 'p', switch_model: true }, home: { thread: 't', worker: 'w' } },
    { how: { kind: 'superbot' as const, worker: 'w' } },
    { how: { place: 'cloud' as const } },
  ];
  const written: object[] = [];
  for (const send of sends) {
    const { bot, at } = service();
    const over = bot.give({ ...order, ...send }, () => {});
    await until(() => at.status === 'running');
    const { at: when, ...rest } = JSON.parse(at.written) as Order;
    expect(typeof when).toBe('number');
    written.push(rest);
    at.status = 'done';
    await over;
  }
  const base = { id: 'id-1', chat: 'c', text: 'x', seat: 'openai', model: 'gpt', earlier: '', files: [] };
  expect(written).toStrictEqual(sends.map((send) => ({ ...base, ...send.how, ...send.home })));
});

test('where work belongs, and that it is code after all, come through the reply', async () => {
  const spot = { project: 'p', name: 'shop', thread: null, title: null };
  for (const [kind, body, want] of [['place', { spots: [spot] }, { spots: [spot] }], ['coding', { why: 'it changes the app' }, { coding: 'it changes the app' }]] as const) {
    const { bot, at, say } = service();
    let shown: Partial<Message> = {};
    const over = bot.give(order, (now) => (shown = { ...shown, ...now }));
    await until(() => at.status === 'running');
    say(kind, body);
    at.status = 'done';
    await over;
    expect(shown).toMatchObject({ ...want, failed: false });
    expect(shown.text).not.toBe('Done.');
  }
});

test('a task waiting for one computer does not start a cloud machine', async () => {
  let woken = 0;
  let reads = 0;
  const call = async (method: string, path: string): Promise<unknown> => {
    if (path === '/v1/workers') return { workers: [] };
    if (path === '/v1/cloud/wake') woken += 1;
    if (method === 'GET') return { id: 'j', chat: 'c', status: ++reads > 3 ? 'done' : 'queued', error: '', worker: '', created_at: 1, updated_at: 1, order: JSON.stringify({ id: 'j', seat: 'sarvam', model: 'm', worker: 'w', kind: 'superbot', files: [] }), events: [] };
    return {};
  };
  await botClient(call as never, {} as never, 1).follow('j', () => {});
  expect(woken).toBe(0);
});

test('work kept to the cloud starts it though a computer is on, and says so when it cannot', async () => {
  for (const [state, want] of [['starting', 'Starting a machine in the cloud'], ['off', 'The cloud could not start this. No time left today.']] as const) {
    let woken = 0;
    let reads = 0;
    const pc = { id: 'w', name: 'PC', cloud: false, live: true, seen_at: 0, seats: [{ id: 'sarvam', name: 'Sarvam', kind: 'api', models: [{ id: 'm', name: 'M' }] }] };
    const call = async (method: string, path: string): Promise<unknown> => {
      if (path === '/v1/workers') return { workers: [pc] };
      if (path === '/v1/cloud/wake') {
        woken += 1;
        return { state, why: state === 'off' ? 'No time left today.' : '' };
      }
      if (method === 'GET') return { id: 'j', chat: 'c', status: ++reads > 3 ? 'done' : 'queued', error: '', worker: '', created_at: 1, updated_at: 1, order: JSON.stringify({ id: 'j', seat: 'sarvam', model: 'm', place: 'cloud', files: [] }), events: [] };
      return {};
    };
    const said: (string | undefined)[] = [];
    await botClient(call as never, {} as never, 1).follow('j', (now) => said.push(now.doing));
    expect(woken).toBeGreaterThan(0);
    expect(said).toContain(want);
  }
});

test('only work that was held and never ran says so', async () => {
  const note = { text: 'Allow this phone on PC: Settings, Phone & devices.' };
  for (const [after, error, held] of [
    [[], 'The computer doing this went away before it finished.', true],
    [[['step', { text: 'Ran it' }]], 'The computer doing this went away before it finished.', false],
    [[], 'That phone was removed from your account.', false],
  ] as const) {
    const { bot, at, say } = service();
    let shown: Partial<Message> = {};
    const over = bot.give(order, (now) => (shown = { ...shown, ...now }));
    await until(() => at.status === 'running');
    say('note', note);
    for (const [kind, body] of after) say(kind, body);
    Object.assign(at, { status: 'failed', error });
    await over;
    expect(!!shown.held).toBe(held);
  }
});


test('a signal during a read brings one prompt read, and a refused join leaves polling as it was', async () => {
  for (const answer of ['ok', 'error']) {
    jest.useFakeTimers();
    const socket = { send: () => {}, close: () => {}, onopen: null, onmessage: null, onclose: null, onerror: null } as Socket;
    const say = (frame: unknown[]) => socket.onmessage?.({ data: JSON.stringify(frame) });
    const topic = 'realtime:person:u';
    let reads = 0;
    let signal = () => {};
    const call = async (method: string, path: string): Promise<unknown> => {
      if (path === '/v1/realtime-token') return { token: `h.${Buffer.from('{"sub":"u"}').toString('base64url')}.s`, expires_at: Date.now() / 1000 + 900, url: 'https://abc.supabase.co', key: 'k' };
      if (path === '/v1/workers') return { workers: [{ id: 'w', name: 'PC', cloud: false, live: true, seen_at: 0, seats: [] }] };
      reads += 1;
      if (reads === 2) signal();
      return { id: 'j', chat: 'c', status: reads > 3 ? 'done' : 'running', error: '', worker: 'w', created_at: 1, updated_at: 1, order: JSON.stringify({ id: 'j', seat: 'sarvam', model: 'm', files: [] }), events: [] };
    };
    const bot = botClient(call as never, {} as never, 10_000);
    const stop = bot.listen(() => socket);
    await jest.advanceTimersByTimeAsync(0);
    socket.onopen!();
    say(['1', '1', topic, 'phx_reply', { status: answer }]);
    signal = () => say([null, null, topic, 'broadcast', { event: 'job' }]);
    const over = bot.follow('j', () => {});
    await jest.advanceTimersByTimeAsync(10_000);
    expect(reads).toBe(2);
    // The signal came during the second read.
    await jest.advanceTimersByTimeAsync(5000);
    expect(reads).toBe(answer === 'ok' ? 3 : 2);
    await jest.advanceTimersByTimeAsync(30_000);
    await over;
    expect(reads).toBe(4);
    stop();
    jest.useRealTimers();
  }
});
