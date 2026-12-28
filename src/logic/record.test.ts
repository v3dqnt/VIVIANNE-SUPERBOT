import { record, spokenRecord, worked } from './record';

const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 24 * 60 * 60_000;

test('only the last seven days count, and work still running is left out', () => {
  const log = [
    { at: NOW - DAY, state: 'done' as const },
    { at: NOW - 2 * DAY, state: 'done' as const },
    { at: NOW - 3 * DAY, state: 'failed' as const },
    { at: NOW - 8 * DAY, state: 'failed' as const },
  ];
  const works = [
    { at: NOW - DAY, state: 'done' as const },
    { at: NOW - DAY, state: 'failed' as const },
    { at: NOW - 60_000, state: 'running' as const },
  ];
  const r = record(log, works, NOW);
  expect(r).toEqual({ done: 2, failed: 1, works: 2, worksFailed: 1 });
  expect(worked(r)).toBe(60);
  expect(spokenRecord(r)).toBe('Last 7 days: 3 things done, 2 jobs on a computer. 60% worked.');
});

test('with nothing yet it says so, and one of each is not made plural', () => {
  const none = record([], [], NOW);
  expect(worked(none)).toBeNull();
  expect(spokenRecord(none)).toBe('Nothing done in the last 7 days yet.');
  expect(spokenRecord(record([{ at: NOW, state: 'done' }], [{ at: NOW, state: 'done' }], NOW))).toBe('Last 7 days: 1 thing done, 1 job on a computer. 100% worked.');
});
