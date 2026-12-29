import { afterDue, nextAt } from './repeat';

const at = (y: number, m: number, d: number, h = 8, min = 0) => new Date(y, m - 1, d, h, min).getTime();

test('each day, it comes again at the same time the next day', () => {
  expect(nextAt(at(2026, 12, 28), 'day', at(2026, 12, 28, 8, 1))).toBe(at(2026, 12, 29));
});

test('a day that was missed is not rung for: the next time is after now', () => {
  expect(nextAt(at(2026, 12, 20), 'day', at(2026, 12, 28, 9))).toBe(at(2026, 12, 29));
  expect(nextAt(at(2026, 12, 20), 'day', at(2026, 12, 28, 7))).toBe(at(2026, 12, 28));
});

test('each weekday skips Saturday and Sunday', () => {
  // 1 January 2027 is a Friday.
  expect(nextAt(at(2027, 1, 1), 'weekday', at(2027, 1, 1, 8, 1))).toBe(at(2027, 1, 4));
  expect(nextAt(at(2027, 1, 4), 'weekday', at(2027, 1, 4, 8, 1))).toBe(at(2027, 1, 5));
});

test('one set long ago does not loop for ever', () => {
  expect(nextAt(at(2001, 1, 1, 7, 30), 'day', at(2026, 12, 28, 9))).toBe(at(2026, 12, 29, 7, 30));
});

test('a skipped clock-change day does not shift the following day’s time', () => {
  // In zones with a spring gap on this date, 02:30 may become 03:30.
  expect(nextAt(at(2027, 3, 13, 2, 30), 'day', at(2027, 3, 14, 4))).toBe(at(2027, 3, 15, 2, 30));
});

test('once it came, a plain one goes and one that comes again moves to its next time, in order', () => {
  const list = [
    { id: 'a', at: at(2026, 12, 28), every: 'day' as const },
    { id: 'b', at: at(2026, 12, 28, 12) },
    { id: 'c', at: at(2026, 12, 28, 13) },
  ];
  const now = at(2026, 12, 28, 8, 1);
  expect(afterDue(list, 'b', now).map((r) => r.id)).toEqual(['a', 'c']);
  expect(afterDue(list, 'a', now)).toEqual([list[1], list[2], { id: 'a', at: at(2026, 12, 29), every: 'day' }]);
  expect(afterDue(list, 'gone', now)).toEqual(list);
});
