import type { Ask } from '../core/world';
import { ANSWER_MS, isOpen, onCard, overdue, relinked, settled, spokenAsk } from './asks';

const NOON = new Date(2026, 11, 28, 12).getTime();
const ask = (more: Partial<Ask> = {}): Ask => ({ id: 'a1', who: 'Priya', question: 'when the lease starts', watch: 'w1', at: NOON, thread: 't', tool: 'mcp__gmail__GMAIL_SEND_EMAIL', card: 3, ...more });
const watch = (id: string) => ({ id, why: 'x', thread: 't', tool: 'x', args: {}, every_minutes: 15 });

test('an answer or an end takes its watch away, and keeps the last twenty to be seen', () => {
  const world = { asks: [ask(), ask({ id: 'a2', watch: 'w2' })], watches: [watch('w1'), watch('w2')] };
  const done = settled(world, 'a1', { answer: 'It starts on 1 February.', at: NOON });
  expect(done.asks[0]).toMatchObject({ answer: 'It starts on 1 February.', answered: NOON });
  expect(isOpen(done.asks[0]!)).toBe(false);
  expect(done.watches.map((w) => w.id)).toEqual(['w2']);
  // Settled once: a second answer changes nothing.
  expect(settled(done, 'a1', { ended: 'x' })).toEqual(done);
  const many = { asks: Array.from({ length: 25 }, (_, i) => ask({ id: `o${i}`, ended: 'old' })).concat(ask()), watches: [watch('w1')] };
  const kept = settled(many, 'a1', { ended: 'No answer in a week, so it stopped watching.' }).asks;
  expect(kept).toHaveLength(20);
  expect(kept.at(-1)).toMatchObject({ id: 'a1' });
});

test('a card written again takes over: in place of the old one, or after they asked for changes', () => {
  expect(relinked([ask()], 't', 'mcp__gmail__GMAIL_SEND_EMAIL', [3], 7)[0]).toMatchObject({ card: 7 });
  expect(relinked([ask({ card: 3, revised: true })], 't', 'mcp__gmail__GMAIL_SEND_EMAIL', [], 7)[0]).toMatchObject({ card: 7, revised: false });
  expect(relinked([ask({ revised: true })], 'other', 'mcp__gmail__GMAIL_SEND_EMAIL', [], 7)[0]).toMatchObject({ card: 3 });
  expect(relinked([ask({ sent: NOON })], 't', 'mcp__gmail__GMAIL_SEND_EMAIL', [3], 7)[0]).toMatchObject({ card: 3 });
  expect(onCard([ask({ sent: NOON }), ask({ id: 'a2' })], 3)).toMatchObject({ id: 'a2' });
});

test('one never sent, or with no answer in a week, is ended', () => {
  expect(overdue([ask()], [3], NOON)).toEqual([]);
  expect(overdue([ask()], [], NOON)).toEqual([{ id: 'a1', why: 'The message was never sent, so no answer is coming.' }]);
  expect(overdue([ask({ revised: true })], [], NOON + 60_000)).toEqual([]);
  expect(overdue([ask({ revised: true })], [], NOON + 25 * 60 * 60_000)).toHaveLength(1);
  expect(overdue([ask({ sent: NOON })], [], NOON + ANSWER_MS)).toEqual([]);
  expect(overdue([ask({ sent: NOON })], [], NOON + ANSWER_MS + 1)).toEqual([{ id: 'a1', why: 'No answer in a week, so it stopped watching.' }]);
  expect(overdue([ask({ ended: 'x' })], [], NOON)).toEqual([]);
});

test('where it stands, in a few words', () => {
  expect(spokenAsk(ask())).toBe('Waits for your Send');
  expect(spokenAsk(ask({ revised: true }))).toBe('Being written again');
  expect(spokenAsk(ask({ sent: NOON }))).toBe('Sent 12:00, waiting for the answer');
  expect(spokenAsk(ask({ answered: NOON, answer: 'On 1 February.' }))).toBe('Answered 12:00: On 1 February.');
  expect(spokenAsk(ask({ ended: 'You stopped it.' }))).toBe('You stopped it.');
});
