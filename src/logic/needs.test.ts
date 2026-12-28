import { empty, type Question } from '../core/world';
import { needs } from './needs';

const q: Question = { kind: 'asked', thread: 'scout', text: 'Which city?', id: 'q', at: 1 };
const finished = { thread: 'scout', title: 'Trip', where: 'PC', failed: false, fresh: true, at: 1 };

test('keeps separate bot requests while counting each open question only once', () => {
  const w = empty();
  w.current = 'prime-chat';
  w.management = { name: 'Scout', thread: w.current, action: 'retire', actor: 'prime', target: 's', value: '' };
  w.promptDrafts = [{ thread: w.current, actor: 'prime', target: 'prime', instructions: 'Be brief' }];
  const list = needs(w, [], [{ ask: q, thread: q.thread }], [finished]);
  expect(list.count).toBe(3);
  expect(list.active.map((a) => a.text)).toEqual(['Delete Scout', 'Review instructions for Prime', 'Which city?']);
  expect(list.over).toEqual([]);
  w.current = q.thread;
  expect(needs(w, [q, q], [], [finished]).active).toEqual(list.active);
  w.retiredThreads = [q.thread];
  expect(needs(w, [q], [], [finished]).count).toBe(2);
});

test('answered questions leave the badge and unrelated finished work stays', () => {
  const w = empty();
  expect(needs(w, [], [], []).count).toBe(0);
  expect(needs(w, [q], [], [{ ...finished, thread: 'other' }]).count).toBe(2);
  expect(needs(w, [], [], [{ ...finished, fresh: false }]).count).toBe(0);
});
