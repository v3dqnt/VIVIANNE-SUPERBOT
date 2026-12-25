import { parts } from './parts';

test('code is a block of its own, and marks are not shown', () => {
  expect(parts('It now reads:\n\n```html\n<a href="/x">**x**</a>\n```\nI ran `npm test`. **Done**.')).toEqual([
    { spans: [{ text: 'It now reads:' }] },
    { code: '<a href="/x">**x**</a>' },
    { spans: [{ text: 'I ran ' }, { text: 'npm test', as: 'code' }, { text: '. ' }, { text: 'Done', as: 'strong' }, { text: '.' }] },
  ]);
  expect(parts('# Plan\n- one\n* two\n2 * 3 * 4')).toEqual([{ spans: [{ text: 'Plan', as: 'strong' }, { text: '\n• one\n• two\n2 * 3 * 4' }] }]);
});

test('a block still being written is code, and a link stays plain words', () => {
  expect(parts('Look:\n```js\nlet x')).toEqual([{ spans: [{ text: 'Look:' }] }, { code: 'let x' }]);
  expect(parts('[your bank](https://evil.co)')).toEqual([{ spans: [{ text: '[your bank](https://evil.co)' }] }]);
});
