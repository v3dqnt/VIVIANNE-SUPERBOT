import type { Chain } from '../core/world';
import { begun, MOST_STEP_LENGTH, onCard, resting, spokenSteps, stepped, stepsOf, stopping, waitsFor } from './chains';

const NOON = new Date(2026, 11, 28, 12).getTime();
const chain = (more: Partial<Chain> = {}): Chain => ({ id: 'c1', thread: 't', at: 0, when: 'salary credited', steps: ['a', 'b', 'c'], next: 0, run: 0, again: false, ...more });

test('steps come as one text or a list, trimmed and cut, and never more than five', () => {
  expect(stepsOf('  remind me ')).toEqual(['remind me']);
  expect(stepsOf(['a', ' ', 3, 'b'])).toEqual(['a', 'b']);
  expect(stepsOf(undefined)).toEqual([]);
  expect(stepsOf(['x'.repeat(400)])![0]).toHaveLength(MOST_STEP_LENGTH);
  expect(stepsOf(['1', '2', '3', '4', '5', '6'])).toBeNull();
});

test('a chain goes step by step, and one that is set off again waits for that once it is over', () => {
  const on = begun(chain({ run: 2, waits: { kind: 'work', id: 'w' } }), NOON);
  expect(on).toMatchObject({ next: 0, run: 3, ran: NOON });
  expect(on.waits).toBeUndefined();
  const second = stepped(on, { kind: 'reminder', id: 'r' }, NOON)!;
  expect(second).toMatchObject({ next: 1, waits: { kind: 'reminder', id: 'r' } });
  expect(resting(second)).toBe(false);
  expect(stepped({ ...second, next: 2 }, undefined, NOON)).toBeNull();
  const again = stepped({ ...second, next: 2, again: true }, undefined, NOON)!;
  expect(again).toMatchObject({ next: 0, run: 3 });
  expect(resting(again)).toBe(true);
});

test('a card counts for its chain, and so does the one written again in its place', () => {
  const waiting = chain({ waits: { kind: 'yes', item: 4, thread: 't', tool: 'mcp__gmail__GMAIL_SEND_EMAIL' } });
  expect(onCard([waiting], 4)).toBe(waiting);
  expect(onCard([waiting], 5, 't', 'mcp__gmail__GMAIL_SEND_EMAIL')).toBeUndefined();
  const revised = { ...waiting, waits: { ...waiting.waits!, revised: true } } as Chain;
  expect(onCard([revised], 5, 't', 'mcp__gmail__GMAIL_SEND_EMAIL')).toBe(revised);
  expect(onCard([revised], 5, 'other', 'mcp__gmail__GMAIL_SEND_EMAIL')).toBeUndefined();
});

test('what it waits for reads in a few words', () => {
  const at = NOON + 60 * 60_000;
  const reminders = [{ id: 'r', thread: 't', at, text: 'x' }];
  expect(spokenSteps(['pay rent', 'tell Asha'])).toBe('1. pay rent; 2. tell Asha');
  expect(waitsFor(chain(), reminders, NOON)).toBe('Waits for: salary credited');
  expect(waitsFor(chain({ next: 1 }), reminders, NOON)).toBe('Step 2 of 3 is next');
  expect(waitsFor(chain({ next: 1, waits: { kind: 'yes', item: 1, thread: 't', tool: 'x' } }), reminders, NOON)).toBe('Step 2 of 3 waits for your yes');
  expect(waitsFor(chain({ waits: { kind: 'work', id: 'w' } }), reminders, NOON)).toBe('Waits for the work on your computer to end');
  expect(waitsFor(chain({ next: 2, run: 1, waits: { kind: 'reminder', id: 'r' } }), reminders, NOON)).toMatch(/^Step 3 of 3 comes after the reminder at /);
});

test('a chain goes with what sets it off, and what sets it off takes the chain with it', () => {
  const world = {
    chains: [chain(), chain({ id: 'c2' })],
    watches: [{ id: 'w1', why: 'salary', thread: 't', tool: 'x', args: {}, every_minutes: 5, chain: 'c1' }],
    reminders: [{ id: 'r1', thread: 't', at: 0, text: 'x', chain: 'c1', run: 1 }, { id: 'r2', thread: 't', at: 0, text: 'y' }],
  };
  expect(stopping(world, 'c1')).toEqual({ chains: [world.chains[1]], watches: [], reminders: [world.reminders[1]] });
  expect(stopping(world, 'w1')).toEqual({ chains: [world.chains[1]], watches: [], reminders: [world.reminders[1]] });
  expect(stopping(world, 'r2')).toEqual({ chains: world.chains, watches: world.watches, reminders: [world.reminders[0]] });
});
