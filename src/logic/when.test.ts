import { clock, day, length } from './when';

test('times read as a person would say them', () => {
  const now = new Date(2026, 11, 24, 0, 5).getTime();
  expect(day(now, now)).toBe('Today');
  expect(day(new Date(2026, 11, 23, 23, 59).getTime(), now)).toBe('Yesterday');
  expect(day(new Date(2026, 11, 20, 9).getTime(), now)).toBe('20 Dec');
  expect(clock(now)).toBe('00:05');
  expect([length(0), length(9_900), length(75_000)]).toEqual(['0:00', '0:09', '1:15']);
});
