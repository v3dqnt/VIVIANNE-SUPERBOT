/// <reference types="node" />
import { createHash } from 'node:crypto';

import { earlierOf, fromBase64, hear, hmac, type JobEvent, type Machine, pairingCode, railOf, readChoice, toBase64, tooMuch, whoRuns } from './jobs';

const sha256 = async (bytes: Uint8Array) => new Uint8Array(createHash('sha256').update(bytes).digest()).buffer;

const model = (id: string, children?: { id: string; name: string }[]) => ({ id, name: id.toUpperCase(), children });
const machine = (name: string, more: Partial<Machine>): Machine => ({ id: name, name, cloud: false, live: true, seen_at: 0, seats: [], ...more });
const api = [{ id: 'openai', name: 'OpenAI', kind: 'api', models: [model('gpt')] }];
const agents = [{ id: 'harness', name: 'Coding agents', kind: 'agent', models: [{ id: 'claude-acp', name: 'Claude', children: [model('haiku')] }] }];

test('a signature is the one the computer makes', async () => {
  // RFC 4231, case 2: `work/secrets.rs` checks the same one.
  expect(await hmac(sha256, 'Jefe', 'what do ya want for nothing?')).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
});

test('a pairing code is read however it was typed', () => {
  const code = '0123456789ABCDEFGHJKMNPQRS';
  expect(pairingCode('01234-56789-ABCDE-FGHJK-MNPQR-S')).toBe(code);
  expect(pairingCode(' ol234 56789 abcde fghjk mnpqr s\n')).toBe(code);
  for (const bad of ['', code.slice(1), `${code}T`, code.replace('S', 'U')]) expect(pairingCode(bad)).toBeNull();
});

test('a computer that is on comes before the cloud, and the cloud before nobody', () => {
  const pc = machine('PC', { seats: [...api, ...agents] });
  const cloud = machine('Box', { cloud: true, seats: api });
  const gpt = { seat: 'openai', model: 'gpt' };
  const claude = { seat: 'harness', model: 'claude-acp' };
  expect(whoRuns([cloud, pc], gpt)).toEqual({ at: 'computer', name: 'PC' });
  expect(whoRuns([cloud, { ...pc, live: false }], gpt)).toEqual({ at: 'cloud', name: 'Box' });
  expect(whoRuns([cloud, { ...pc, live: false }], claude)).toMatchObject({ at: 'nobody', why: expect.stringContaining('PC') });
  expect(whoRuns([], gpt).at).toBe('nobody');
});

test('the rail has each provider and each coding agent once, with the default model first', () => {
  const rail = railOf([machine('Box', { cloud: true, seats: api }), machine('PC', { live: false, seats: [...agents, ...api] })]);
  expect(rail.map((r) => [r.key, r.agent])).toEqual([['openai', false], ['harness/claude-acp', true]]);
  expect(rail[0]!.models).toHaveLength(1);
  expect(rail[0]!.models[0]!.place.at).toBe('cloud');
  expect(rail[1]!.models.map((m) => [m.choice.sub, m.place.at])).toEqual([[undefined, 'nobody'], ['haiku', 'nobody']]);
});

test('what a job said becomes a reply, and a question closes when it is answered, given up on or over', () => {
  const ask = (n: number) => ({ kind: 'ask', body: { ask: `q${n}`, title: 'Run it?', detail: 'rm x', always: '' } });
  const events: JobEvent[] = [
    { kind: 'text', body: { text: 'One' } },
    ask(1),
    { kind: 'answer', body: { ask: 'q1', say: 'allow' } },
    { kind: 'step', body: { text: 'Ran it', failed: true } },
    ask(2),
    { kind: 'note', body: { ask: 'q2', text: 'Nobody answered.' } },
    ask(3),
    { kind: 'text', body: { text: 'Two' } },
    { kind: 'file', body: { index: 0, name: 'a.txt', size: 3, sha256: 'x' } },
    { kind: 'later', body: null },
  ].map((e, seq) => ({ ...e, seq }));
  const heard = hear(events, false);
  expect(heard).toMatchObject({ text: 'One\n\nTwo', steps: [{ text: 'Ran it', failed: true }], notes: ['Nobody answered.'] });
  expect(heard.files).toHaveLength(1);
  expect(heard.asks.map((a) => a.ask)).toEqual(['q3']);
  expect(hear(events, true).asks).toEqual([]);
});

test('bytes survive the way there and back, and limits are said before anything is sent', () => {
  const bytes = Uint8Array.from({ length: 20_000 }, (_, i) => i % 256);
  expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  expect(toBase64(new Uint8Array(0))).toBe('');
  expect(tooMuch([{ size: 20 * 1024 * 1024 }])).toBeNull();
  expect(tooMuch([{ size: 20 * 1024 * 1024 }, { size: 1 }])).toContain('20 MB');
  expect(tooMuch(Array(11).fill({ size: 1 }))).toContain('10 files');
});

test('what was said before keeps the newest, and a damaged choice reads as none', () => {
  const long = earlierOf([{ from: 'you', text: 'x'.repeat(9000) }, { from: 'bot', text: 'newest' }]);
  expect(long.endsWith('You: newest')).toBe(true);
  expect(long.length).toBeLessThanOrEqual(6000);
  expect(readChoice('{"seat":"a","model":"b","name":"c"}')).toEqual({ seat: 'a', model: 'b', name: 'c' });
  for (const bad of [null, '', '{}', '[1]', '{"seat":1,"model":"b","name":"c"}']) expect(readChoice(bad)).toBeNull();
});
