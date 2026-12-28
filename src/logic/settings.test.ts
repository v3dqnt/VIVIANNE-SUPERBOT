import { DEFAULTS, readSettings } from './settings';

test('it starts able to act, and what was turned off stays off', () => {
  for (const text of [null, '', 'not json', 'null', '7', '[]']) expect(readSettings(text)).toEqual(DEFAULTS);
  expect(readSettings('{"auto":false,"approve":"yes","microphone":true}')).toEqual({ ...DEFAULTS, auto: false, approve: false });
  expect(readSettings('{"language":"ta-IN"}').language).toBe('ta-IN');
  expect(readSettings('{"review":false}')).toEqual({ ...DEFAULTS, review: false });
  for (const bad of ['"xx"', 'true', 'null']) expect(readSettings(`{"language":${bad}}`).language).toBe('');
});
