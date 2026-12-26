import { pieces } from './code';

const as = (code: string, language: string, kind: string) => pieces(code, language).filter((p) => p.as === kind).map((p) => p.text);

test('what stands out in code, and nothing is lost', () => {
  const ts = "const a = 'x // y'; // note\nreturn 42 /* b */";
  expect(as(ts, 'ts', 'word')).toEqual(['const', 'return']);
  expect(as(ts, 'ts', 'quote')).toEqual(["'x // y'"]);
  expect(as(ts, 'ts', 'note')).toEqual(['// note', '/* b */']);
  expect(as(ts, 'ts', 'number')).toEqual(['42']);
  expect(as('x = "#a" # b', 'python', 'note')).toEqual(['# b']);
  expect(as('{"a": "b", "c": 1}', 'json', 'word')).toEqual(['"a"', '"c"']);
  expect(as('select a from b -- c', 'sql', 'word')).toEqual(['select', 'from']);
  expect(pieces('+a\n-b\n c', 'diff')).toEqual([{ text: '+a\n', as: 'more' }, { text: '-b\n', as: 'less' }, { text: ' c' }]);
  for (const [code, lang] of [[ts, 'ts'], ['a "open', 'js'], ['<a href="x">b</a>', 'html'], ['`${a', 'js'], ['anything', '']] as const) expect(pieces(code, lang).map((p) => p.text).join('')).toBe(code);
});

test('a long line does not hold the app up', () => {
  const from = Date.now();
  for (const bad of ['"'.repeat(50_000), "'\\".repeat(20_000), '/*'.repeat(20_000), 'a'.repeat(50_000)]) pieces(bad, 'js');
  expect(Date.now() - from).toBeLessThan(2000);
});
