import { DEFAULTS, readSettings } from './settings';

test('it starts able to act, and what was turned off stays off', () => {
  for (const text of [null, '', 'not json', 'null', '7', '[]']) expect(readSettings(text)).toEqual(DEFAULTS);
  expect(readSettings('{"auto":false,"approve":"yes","microphone":true}')).toEqual({ ...DEFAULTS, auto: false, approve: false });
});
