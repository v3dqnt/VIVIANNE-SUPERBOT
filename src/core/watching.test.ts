import { fromWorks, memorySource, type LiveRun, showable } from './watching';
import { empty, type World } from './world';

/** A world that changes by hand, as the assistant's does. */
function worldOf(start: Partial<World>) {
  let world: World = { ...empty(), ...start };
  const listeners = new Set<() => void>();
  return {
    world: () => world,
    subscribe(run: () => void) {
      listeners.add(run);
      return () => void listeners.delete(run);
    },
    set(part: Partial<World>) {
      world = { ...world, ...part };
      listeners.forEach((run) => run());
    },
  };
}

const message = (more: object = {}) => ({ id: 'm1', from: 'bot' as const, at: 1, text: '', streaming: true, ...more });
const thread = (more: object = {}) => ({ id: 't1', title: 'Site', at: 1, rev: 0, messages: [message(more)] });
const work = { id: 'w1', thread: 't1', message: 'm1', title: 'Fix the site', at: 1, state: 'running' as const, seen: false, on: 'Cloud' };

test('work going on shows as runs, line by line as it comes, each with when it was first seen', () => {
  const clock = { now: 100 };
  const read = worldOf({ works: [work, { ...work, id: 'w2', state: 'done' }], threads: [thread({ doing: 'Sending' })] });
  const source = fromWorks(read, { now: () => clock.now });
  expect(source.runs().map((r) => r.id)).toEqual(['w1']);
  const heard: LiveRun[] = [];
  const stop = source.subscribe('w1', (r) => heard.push(r));
  expect(heard).toEqual([{ id: 'w1', title: 'Fix the site', state: 'running', on: 'Cloud', thread: 't1', lines: [{ at: 100, text: 'Sending', kind: 'step' }] }]);

  clock.now = 200;
  read.set({ threads: [thread({ steps: [{ text: 'Read the code', failed: false }, { text: 'Ran the tests', failed: true }], text: 'Half done' })] });
  expect(heard.at(-1)!.lines).toEqual([
    { at: 200, text: 'Read the code', kind: 'step' },
    { at: 200, text: 'Ran the tests', kind: 'error' },
    { at: 200, text: 'Half done', kind: 'output' },
  ]);

  // The reply grows in place: it is one line, kept at when it began.
  clock.now = 300;
  read.set({ threads: [thread({ steps: [{ text: 'Read the code', failed: false }, { text: 'Ran the tests', failed: true }], text: 'Half done, and more' })] });
  expect(heard.at(-1)!.lines.at(-1)).toEqual({ at: 200, text: 'Half done, and more', kind: 'output' });

  // Something else in the world changed: nothing new is told.
  const told = heard.length;
  read.set({ paused: true });
  expect(heard.length).toBe(told);

  read.set({ works: [{ ...work, state: 'failed' }], threads: [thread({ text: 'It broke', failed: true, streaming: false })] });
  expect(heard.at(-1)).toMatchObject({ state: 'failed', lines: [{ text: 'It broke', kind: 'error' }] });
  expect(source.runs()).toEqual([]);
  stop();
  read.set({ works: [{ ...work, title: 'Renamed' }] });
  expect(heard.at(-1)!.title).toBe('Fix the site');
});

test('work can only be stopped, and only when a way to stop it is given; it is never paused', async () => {
  const read = worldOf({ works: [work], threads: [thread()] });
  expect(fromWorks(read).stop).toBeUndefined();
  const stopped: string[] = [];
  const source = fromWorks(read, { stop: async (m) => void stopped.push(m) });
  expect(source.pause).toBeUndefined();
  expect(source.resume).toBeUndefined();
  await source.stop!('w1');
  await source.stop!('nothing');
  expect(stopped).toEqual(['m1']);
  // A work that is not on the phone is not followed.
  const heard: LiveRun[] = [];
  source.subscribe('gone', (r) => heard.push(r));
  expect(heard).toEqual([]);
});

test('a source in memory: lines and pictures as they come, and its controls', async () => {
  const { source, add, line, set } = memorySource();
  add({ id: 'r1', title: 'Build', state: 'running', lines: [] });
  const heard: LiveRun[] = [];
  const stop = source.subscribe('r1', (r) => heard.push(r));
  line('r1', { at: 1, text: 'npm test', kind: 'step' });
  set('r1', { screen: 'data:image/png;base64,iVBORw0KGgo=' });
  expect(heard.at(-1)).toEqual({ id: 'r1', title: 'Build', state: 'running', lines: [{ at: 1, text: 'npm test', kind: 'step' }], screen: 'data:image/png;base64,iVBORw0KGgo=' });
  await source.pause!('r1');
  expect(heard.at(-1)!.state).toBe('paused');
  expect(source.runs().map((r) => r.id)).toEqual(['r1']);
  await source.resume!('r1');
  await source.stop!('r1');
  expect(heard.at(-1)!.state).toBe('failed');
  // What has ended does not start again.
  await source.resume!('r1');
  expect(heard.at(-1)!.state).toBe('failed');
  expect(source.runs()).toEqual([]);
  stop();
  expect(memorySource([], false).source.pause).toBeUndefined();
});

test('only a picture that is safe to show is shown', () => {
  expect(showable('https://sandbox.example/shot.png')).toBe(true);
  expect(showable('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
  expect(showable('http://plain.example/shot.png')).toBe(false);
  expect(showable('file:///etc/hosts')).toBe(false);
  expect(showable('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
  expect(showable(undefined)).toBe(false);
});
