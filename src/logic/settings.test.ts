import { OFF, readSettings } from './settings';

test('everything is off unless a true was stored', () => {
  expect(Object.values(OFF).every((v) => v === false)).toBe(true);
  for (const text of [null, '', 'x', '[]', '"a"', 'null', '{"approve":"true"}', '{"approve":1}']) {
    expect(readSettings(text)).toEqual(OFF);
  }
  expect(readSettings('{"approve":true,"extra":true}')).toEqual({ ...OFF, approve: true });
});
