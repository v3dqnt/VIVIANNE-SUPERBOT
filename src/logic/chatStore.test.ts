import { chatStore } from './chatStore';

test('a streaming reply wakes only its own row, once a frame', () => {
  const frames: (() => void)[] = [];
  const store = chatStore([{ id: 'a', from: 'you', text: 'hi', at: 0 }], (run) => frames.push(run));
  store.add({ id: 'b', from: 'bot', text: '', at: 0, streaming: true });
  const ids = store.ids();
  const list = jest.fn();
  const first = jest.fn();
  const second = jest.fn();
  store.subscribeIds(list);
  store.subscribe('a', first);
  store.subscribe('b', second);

  store.patch('b', { text: 'one ' });
  store.patch('b', { text: 'one two' });
  expect(frames).toHaveLength(1);
  expect(second).not.toHaveBeenCalled();
  frames.shift()?.();

  expect(store.get('b')?.text).toBe('one two');
  expect(second).toHaveBeenCalledTimes(1);
  expect(first).not.toHaveBeenCalled();
  expect(list).not.toHaveBeenCalled();
  expect(store.ids()).toBe(ids);
});

test('finishing keeps what was still waiting and says what went wrong', () => {
  const store = chatStore([], () => {});
  store.add({ id: 'b', from: 'bot', text: '', at: 0, streaming: true });
  store.patch('b', { text: 'half' });
  store.finish('b', 'Not sent');
  expect(store.get('b')).toMatchObject({ text: 'half\nNot sent', streaming: false, failed: true });
});

test('the mood follows the reply: thinking, writing, resting', () => {
  const store = chatStore([], (run) => run());
  const moods: string[] = [];
  store.subscribeMood(() => moods.push(store.mood()));
  store.add({ id: 'a', from: 'you', text: 'hi', at: 0 });
  store.add({ id: 'b', from: 'bot', text: '', at: 0, streaming: true });
  store.patch('b', { text: 'one ' });
  store.patch('b', { text: 'one two' });
  store.finish('b');
  expect(moods).toEqual(['thinking', 'writing', 'resting']);
});

test('activity changes within one mood and clears on finish', () => {
  const store = chatStore([], (run) => run());
  store.add({ id: 'b', from: 'bot', text: '', at: 0, streaming: true });
  const update = jest.fn();
  store.subscribeMood(update);
  store.patch('b', { doing: 'Reading files' });
  expect(store.activity()).toBe('Reading files');
  store.patch('b', { doing: 'Searching' });
  expect(update).toHaveBeenCalledTimes(2);
  store.finish('b');
  expect(store.activity()).toBe('');
});
