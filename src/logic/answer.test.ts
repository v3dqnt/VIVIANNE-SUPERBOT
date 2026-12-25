import { answer } from './answer';

const no = () => Promise.reject(new Error('offline'));
const question = { kind: 'job' as const, id: '1', ask: { ask: 'q', title: 't', detail: '', always: '' }, for: '', where: 'PC' };
const client = (parts: Parameters<typeof answer>[0]) => parts;

test('an answer that did not arrive is told apart from one that came too late', async () => {
  const still = async () => [question];
  const none = async () => [];
  expect(await answer(client({ decide: async () => {}, approvals: none }), '1', 'allow')).toEqual({ outcome: 'counted', open: [] });
  expect((await answer(client({ decide: no, approvals: still }), '1', 'allow')).outcome).toBe('failed');
  expect((await answer(client({ decide: no, approvals: none }), '1', 'allow')).outcome).toBe('closed');
  expect(await answer(client({ decide: no, approvals: no }), '1', 'allow')).toEqual({ outcome: 'unknown', open: null });
  expect((await answer(client({ decide: async () => {}, approvals: no }), '1', 'refuse')).outcome).toBe('counted');
});
