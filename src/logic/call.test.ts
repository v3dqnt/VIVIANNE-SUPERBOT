import { type Call, type CallEvent, idle, mayRing, next } from './call';

const run = (...events: CallEvent[]) => events.reduce<Call>(next, idle);

test('outgoing and incoming calls reach active and end', () => {
  expect(run('dial', 'answer', 'connected')).toEqual({ at: 'active' });
  expect(run('ring', 'answer', 'connected', 'hangup')).toEqual({ at: 'ended', why: 'hung up' });
  expect(run('ring', 'decline')).toEqual({ at: 'ended', why: 'declined' });
  expect(run('ring', 'timeout')).toEqual({ at: 'ended', why: 'missed' });
  expect(run('dial', 'timeout')).toEqual({ at: 'ended', why: 'no answer' });
  expect(run('dial', 'answer', 'timeout')).toEqual({ at: 'ended', why: 'no answer' });
  expect(run('dial', 'hangup', 'dial')).toEqual({ at: 'outgoing' });
});

test('events that make no sense change nothing', () => {
  expect(run('answer', 'connected', 'hangup')).toEqual(idle);
  expect(run('dial', 'ring', 'connected')).toEqual({ at: 'outgoing' });
  expect(run('dial', 'answer', 'connected', 'timeout', 'ring')).toEqual({ at: 'active' });
});

test('the bot rings only when allowed, running and awake', () => {
  const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m);
  expect(mayRing(true, false, at(8))).toBe(true);
  expect(mayRing(true, false, at(21, 59))).toBe(true);
  expect(mayRing(true, false, at(22))).toBe(false);
  expect(mayRing(true, false, at(7, 59))).toBe(false);
  expect(mayRing(false, false, at(12))).toBe(false);
  expect(mayRing(true, true, at(12))).toBe(false);
});
