import { type Block, markdown } from './markdown';

const words = (b: Block | undefined) => (b?.kind === 'text' ? b.spans.map((s) => s.text).join('') : '');

test('headings, emphasis, code and line breaks', () => {
  expect(markdown('## Plan\nIt is **very *good***, ~~no~~ `a < b` &amp; done\nnext')).toEqual([
    { kind: 'text', level: 2, spans: [{ text: 'Plan' }] },
    {
      kind: 'text',
      spans: [
        { text: 'It is ' }, { text: 'very ', strong: true }, { text: 'good', strong: true, em: true }, { text: ', ' }, { text: 'no', strike: true },
        { text: ' ' }, { text: 'a < b', code: true }, { text: ' & done\nnext' },
      ],
    },
  ]);
  expect(markdown('```html\n<a href="/x">**x**</a>\n```')).toEqual([{ kind: 'code', language: 'html', text: '<a href="/x">**x**</a>' }]);
  expect(markdown('2 * 3 * 4 and snake_case_name')).toEqual([{ kind: 'text', spans: [{ text: '2 * 3 * 4 and snake_case_name' }] }]);
});

test('lists inside lists, tasks, quotes, tables and rules', () => {
  const [list] = markdown('3. three\n   - inner\n4. four');
  expect(list).toMatchObject({ kind: 'list', start: 3, items: [{ blocks: [{ kind: 'text' }, { kind: 'list', start: null }] }, {}] });
  const [tasks] = markdown('- [x] done\n- [ ] open');
  expect(tasks).toMatchObject({ kind: 'list', items: [{ checked: true }, { checked: false }] });
  expect(tasks?.kind === 'list' && tasks.items.map((i) => words(i.blocks[0]))).toEqual(['done', 'open']);
  expect(markdown('> said\n\n---')).toEqual([{ kind: 'quote', blocks: [{ kind: 'text', spans: [{ text: 'said' }] }] }, { kind: 'rule' }]);
  expect(markdown('| a | b |\n|---|---|\n| **1** | 2 |')).toEqual([{ kind: 'table', head: [[{ text: 'a' }], [{ text: 'b' }]], rows: [[[{ text: '1', strong: true }], [{ text: '2' }]]] }]);
});

test('a link keeps its real address, and only web addresses can be opened', () => {
  expect(markdown('[your bank](https://evil.co/x)')).toEqual([{ kind: 'text', spans: [{ text: 'your bank', link: 'https://evil.co/x' }] }]);
  expect(markdown('https://a.dev')).toEqual([{ kind: 'text', spans: [{ text: 'https://a.dev', link: 'https://a.dev/' }] }]);
  for (const bad of ['[x](javascript:alert(1))', '[x](intent://a#Intent;end)', '[x](file:///etc)', '[x](vivianne://callback)']) {
    expect(markdown(bad)).toEqual([{ kind: 'text', spans: [{ text: bad }] }]);
  }
});

test('a picture is an address to open, never one to load, and HTML stays text', () => {
  expect(markdown('See ![chart](https://evil.co/?q=secret) here')).toEqual([{ kind: 'text', spans: [{ text: 'See ' }] }, { kind: 'picture', alt: 'chart', link: 'https://evil.co/?q=secret' }, { kind: 'text', spans: [{ text: ' here' }] }]);
  expect(markdown('![x](file:///etc/hosts)')).toEqual([{ kind: 'text', spans: [{ text: 'x' }] }]);
  expect(markdown('<img src="https://evil.co">')).toEqual([{ kind: 'text', spans: [{ text: '<img src="https://evil.co">' }] }]);
  expect(words(markdown('a <blink>c</blink>')[0])).toBe('a <blink>c</blink>');
});

test('every beginning of a reply can be shown, and a very long one does not hold the app up', () => {
  const whole = '# A\n\n**b** and `c`\n\n- [ ] d\n  1. e\n\n| f | g |\n|---|---|\n| h | i |\n\n```js\nlet j\n```\n> [k](https://l.m)';
  for (let i = 0; i <= whole.length; i++) expect(() => markdown(whole.slice(0, i))).not.toThrow();
  expect(markdown('Look:\n```js\nlet x')[1]).toEqual({ kind: 'code', language: 'js', text: 'let x' });
  const from = Date.now();
  markdown('**a** `b` [c](https://d.e)\n\n'.repeat(3000));
  markdown('['.repeat(20_000));
  markdown('*a'.repeat(20_000));
  expect(Date.now() - from).toBeLessThan(3000);
});

test('the HTML that only says how words look', () => {
  expect(markdown('a<br>b H<sub>2</sub>O x<sup>10</sup> <kbd>Ctrl</kbd> <u>u</u> <b>*c*</b> <i>left open')).toEqual([
    { kind: 'text', spans: [{ text: 'a' }, { text: '\n' }, { text: 'b H' }, { text: '₂' }, { text: 'O x' }, { text: '¹⁰' }, { text: ' ' }, { text: 'Ctrl', code: true }, { text: ' ' }, { text: 'u', under: true }, { text: ' ' }, { text: 'c', strong: true, em: true }, { text: ' ' }, { text: '<i>' }, { text: 'left open' }] },
  ]);
  expect(markdown('<details><summary>More</summary>\n\n- one\n\n</details>\n\nafter')).toEqual([
    { kind: 'fold', title: [{ text: 'More' }], blocks: [{ kind: 'list', start: null, items: [{ blocks: [{ kind: 'text', spans: [{ text: 'one' }] }] }] }] },
    { kind: 'text', spans: [{ text: 'after' }] },
  ]);
});

test('notices, footnotes and the side a column stands on', () => {
  expect(markdown('> [!WARNING]\n> Hot **now**')).toEqual([{ kind: 'quote', note: 'warning', blocks: [{ kind: 'text', spans: [{ text: 'Hot ' }, { text: 'now', strong: true }] }] }]);
  expect(markdown('> [!OTHER] x')).toMatchObject([{ kind: 'quote', blocks: [{ kind: 'text' }] }]);
  expect(markdown('It is so.[^1]\n\n[^1]: Says [who](https://a.dev)')).toEqual([
    { kind: 'text', spans: [{ text: 'It is so.' }, { text: '¹' }] },
    { kind: 'rule' },
    { kind: 'list', start: 1, items: [{ blocks: [{ kind: 'text', spans: [{ text: 'Says ' }, { text: 'who', link: 'https://a.dev/' }] }] }] },
  ]);
  expect(markdown('| a | b |\n|---|--:|\n| 1 | 2 |')).toMatchObject([{ kind: 'table', sides: [null, 'right'] }]);
});

test('formulas read as formulas, and money stays money', () => {
  const one = (text: string) => markdown(text).map((b) => (b.kind === 'math' ? b.text : words(b))).join('|');
  expect(one('So $E = mc^2$ and \\(a_1 \\le \\frac{x+1}{2}\\).')).toBe('So E = mc² and a₁ ≤ (x+1)/2.');
  expect(one('$$\\sum_{i=1}^{n} x_i = \\sqrt{2}$$')).toBe('∑ᵢ₌₁ⁿ xᵢ = √2');
  expect(one('\\[\n\\begin{aligned}a &= b \\\\ c &= \\text{all of } \\mathbb{R}\\end{aligned}\n\\]')).toBe('a = b\nc = all of ℝ');
  expect(one('It costs $5 and $10, or $20.')).toBe('It costs $5 and $10, or $20.');
  expect(one('`$x^2$`')).toBe('$x^2$');
});
