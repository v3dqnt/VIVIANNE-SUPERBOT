import { desktopOf, turnsOver } from './waiting';
import { empty, type Thread, type Work } from './world';

const NOW = 10 * 86_400_000;
const doc = (last: object, more: object = {}) => ({ workspace: '', home: { worker: 'pc', name: 'PC', folder: 'shop' }, provider: 'harness', model: 'claude', history: [{ role: 'user', text: 'Fix it' }, last], ...more });
const thread = (id: string, more: Partial<Thread>): Thread => ({ id, title: id, at: NOW - 1000, rev: 2, messages: [], ...more });
const desktop = { worker: 'pc', name: 'PC', folder: 'shop', seat: 'harness', model: 'claude', over: true };
const work = (thread_: string, more: Partial<Work>): Work => ({ id: `w-${thread_}`, thread: thread_, message: 'm', title: 'Snake', at: NOW - 500, state: 'done', seen: false, ...more });

test('a turn is over only when the agent spoke last and wants no tool', () => {
  expect(desktopOf(doc({ role: 'assistant', text: 'Done.' }))).toEqual(desktop);
  // Saved in the middle: a tool is still to run, its result came last, or nothing was said yet.
  for (const last of [{ role: 'assistant', text: 'Let me look.', tool_calls: [{}] }, { role: 'tool', text: 'ok' }, { role: 'assistant', text: ' ' }, { role: 'user', text: 'Go on' }]) {
    expect(desktopOf(doc(last))?.over).toBe(false);
  }
  // What the app put in for the model is nobody's turn.
  expect(desktopOf(doc({ role: 'user', text: 'x', context: true }, { history: [{ role: 'assistant', text: 'Done.' }, { role: 'user', text: 'x', context: true }] }))?.over).toBe(true);
});

test('a conversation from a phone lives on no computer, and a computer may not say its name', () => {
  for (const home of [undefined, null, {}, { worker: 7 }, { folder: 'shop' }]) expect(desktopOf(doc({ role: 'assistant', text: 'Hi' }, { home }))).toBeUndefined();
  expect(desktopOf(doc({ role: 'assistant', text: 'Hi' }, { home: { worker: 'pc' } }))).toMatchObject({ worker: 'pc', name: 'your computer', folder: '' });
});

test('it lists what finished until they opened, answered or closed it, newest first', () => {
  const world = {
    ...empty(), since: NOW - 5000,
    threads: [
      thread('new', { desktop }), thread('read', { desktop, opened: 2 }), thread('closed', { desktop, closed: 2 }), thread('went on', { desktop, closed: 1, opened: 1, rev: 3 }),
      thread('running', { desktop: { ...desktop, over: false } }), thread('before', { desktop, at: NOW - 6000 }), thread('old', { desktop, at: NOW - 8 * 86_400_000 }), thread('phone', {}),
    ],
    works: [work('job', { on: 'the cloud' }), work('failed', { state: 'failed', seen: true, at: NOW - 400 }), work('busy', {}), work('busy', { id: 'w2', state: 'running', at: NOW - 100 }), work('answered', { closed: true })],
  };
  const over = turnsOver(world, NOW);
  expect(over.map((o) => o.thread)).toEqual(['failed', 'job', 'new', 'read', 'went on', 'before']);
  expect(over.filter((o) => o.fresh).map((o) => o.thread)).toEqual(['job', 'new', 'went on']);
  expect(over[0]).toMatchObject({ failed: true, where: 'your computer' });
  expect(over[1]).toMatchObject({ where: 'the cloud' });
  expect(over[2]).toMatchObject({ where: 'shop on PC' });
});
