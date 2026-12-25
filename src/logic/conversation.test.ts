import { gzipSync, strToU8 } from 'fflate';

import { transcript, read, unpack } from './conversation';

const pack = (bytes: Uint8Array) => {
  let text = '';
  for (const b of gzipSync(bytes)) text += String.fromCharCode(b);
  return btoa(text);
};

test('unpacks what the desktop packs, in any script', () => {
  const text = JSON.stringify({ history: [{ role: 'user', text: 'नमस्ते 👋' }] });
  expect(unpack(pack(strToU8(text)))).toBe(text);
});

test('one that unpacks to too much, is cut short, or is not one is refused', () => {
  expect(() => unpack(pack(new Uint8Array(3_000_000)), 1_000_000)).toThrow('too long');
  const whole = atob(pack(strToU8(JSON.stringify(Array.from({ length: 400 }, (_, i) => i * 7919)))));
  for (let left = 1; left < whole.length; left++) expect(() => unpack(btoa(whole.slice(0, left)))).toThrow();
  expect(() => unpack(btoa('not gzip'))).toThrow();
  expect(() => transcript('{}')).toThrow('not a conversation');
});

test('shows what people said, not what the app added or tools printed', () => {
  const said = transcript(
    JSON.stringify({
      history: [
        { role: 'system', text: 'rules' },
        { role: 'user', text: 'the clock', context: 'TimeContext' },
        { role: 'user', text: 'Fix the test', at: 1000 },
        { role: 'assistant', text: '', tool_calls: [{ id: '1' }, { id: '2' }] },
        { role: 'tool', text: 'secret output', tool_call_id: '1' },
        { role: 'assistant', text: 'Fixed.', at: 2000 },
        null,
        { role: 'user', text: 7 },
      ],
    }),
  );
  expect(said).toEqual([
    { id: '2', from: 'you', text: 'Fix the test', at: 1000, tools: 0 },
    { id: '5', from: 'agent', text: 'Fixed.', at: 2000, tools: 2 },
  ]);
});

test('a damaged conversation is explained in plain words', () => {
  for (const body of ['bm9wZQ==', '%%%', '']) expect(() => read(body)).toThrow('damaged');
});
