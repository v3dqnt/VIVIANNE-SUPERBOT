import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { strToU8, zipSync } from 'fflate';

import type { Block } from '../markdown';
import { ownDrawing } from './drawing';
import { called, documentText, kindOf, openDocument, rich } from './open';
import { page } from './page';
import { column, letters, separated, shown } from './sheets';
import { read } from './xml';

const sample = (name: string) => openDocument(name, new Uint8Array(readFileSync(join(__dirname, 'samples', name))));
const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([n, t]) => [n, strToU8(t)])));
const said = (b: Block | undefined) => (b?.kind === 'text' ? b.spans.map((s) => s.text).join('') : '');

test('a Word file: headings, words, lists in lists, a table and a picture, in order', () => {
  const doc = sample('sample.docx');
  if (doc?.kind !== 'blocks') throw new Error('not read');
  const b = doc.blocks;
  expect(b[0]).toEqual({ kind: 'text', level: 1, spans: [{ text: 'Trip to Hampi' }] });
  expect(b[1]).toEqual({ kind: 'text', spans: [{ text: 'Two days, ' }, { text: 'three people', strong: true }, { text: ' and ' }, { text: 'one car', em: true }, { text: '.' }] });
  expect(b.map((x) => x.kind)).toEqual(['text', 'text', 'text', 'list', 'text', 'list', 'table', 'picture', 'text']);
  expect(b[3]).toMatchObject({ start: null, items: [{ blocks: [{}, { kind: 'list' }] }, {}] });
  expect(b[5]).toMatchObject({ start: 1, items: [{}, {}] });
  expect(b[6]).toMatchObject({ head: [[{ text: 'Day' }], [{ text: 'Place' }], [{ text: 'Hours' }]] });
  expect(b[7]?.kind === 'picture' && b[7].data).toMatch(/^data:image\/png;base64,iVBOR/);
  expect(documentText(doc)).toContain('- Water\n  - Two litres each\n- Hats');
  expect(documentText(doc)).toContain('| Sat | Virupaksha temple | 3 |');
});

test('a spreadsheet: sheets in order, values as they are shown, and nothing hidden', () => {
  const doc = sample('sample.xlsx');
  if (doc?.kind !== 'sheets') throw new Error('not read');
  expect(doc.sheets.map((s) => s.name)).toEqual(['Budget', 'Guests']);
  const [budget] = doc.sheets;
  expect(budget!.rows[0]!.slice(0, 5)).toEqual(['Item', 'When', 'Cost', 'Share', 'Paid'].map((text) => ({ text, strong: true })));
  expect(budget!.rows[2]!.slice(0, 5).map((c) => c.text)).toEqual(['Food, for 80', '10 Jan 2027', '₹87,500.50', '35%', 'FALSE']);
  expect(budget!.rows[1]![2]).toEqual({ text: '₹1,25,000.00', right: true });
  expect(budget!.rows[6]![6]).toEqual({ text: 'Far away' });
  expect(documentText(doc)).toContain('| 3 | Food, for 80 | 10 Jan 2027 |');
});

test('a presentation: slides where things stand, and the same as words', () => {
  const doc = sample('sample.pptx');
  if (doc?.kind !== 'slides') throw new Error('not read');
  const { deck } = doc;
  expect([Math.round(deck.width), Math.round(deck.height), deck.slides.length]).toEqual([960, 540, 4]);
  const [first, second, third, fourth] = deck.slides;
  expect(first!.background).toBe('#12243a');
  // Its place comes from the layout, since the slide itself names none.
  expect(first!.shapes[0]).toMatchObject({ kind: 'text', lines: [{ align: 'center', words: [{ text: 'Solar for the school', size: 44, color: '#ffffff' }] }] });
  expect(first!.shapes[0]!.w).toBeGreaterThan(300);
  expect(second!.shapes[1]).toMatchObject({ kind: 'text', lines: [{ bullet: '•', level: 0 }, { level: 1 }, { level: 0 }] });
  expect(second!.notes).toBe('Pause here.');
  expect(third!.shapes.map((s) => s.kind)).toEqual(['text', 'table', 'text', 'picture']);
  expect(third!.shapes[2]).toMatchObject({ fill: '#e9b44c', anchor: 'center' });
  expect(fourth!.shapes[0]).toMatchObject({ kind: 'chart', chart: { as: 'columns', rows: [['', 'Units'], ['Q1', '120'], ['Q2', '180']] } });
  expect(documentText(doc)).toContain('# Slide 2\n\n## Why now\n\n- Bills rose 18% in a year\n  - Most of it at midday');
});

test('numbers read as their format says', () => {
  const cases: [number, string | undefined, string][] = [
    [0.1 + 0.2, undefined, '0.3'], [1234567.891, '#,##0.00', '1,234,567.89'], [-5, '0.0', '-5.0'], [-1200, '#,##0;(#,##0)', '(1,200)'], [0.256, '0.0%', '25.6%'],
    [1500000, '0.0,,"M"', '1.5M'], [12, '"Rs. "0', 'Rs. 12'], [46000, 'yyyy-mm-dd', '9 Dec 2025'], [46000.75, 'dd/mm/yy hh:mm', '9 Dec 2025, 18:00'], [0.5, 'h:mm AM/PM', '12:00'], [7, '@', '7'], [3, 'General', '3'], [99.5, '$#,##0.00', '$99.50'],
  ];
  for (const [value, format, wanted] of cases) expect([format, shown(value, format)]).toEqual([format, wanted]);
  expect(['A', 'Z', 'AA', 'BC'].map(column)).toEqual([0, 25, 26, 54]);
  expect([0, 25, 26, 54].map(letters)).toEqual(['A', 'Z', 'AA', 'BC']);
});

test('values with commas between them, also inside quotes', () => {
  expect(separated('name,note\r\nAnn,"a, ""b""\nc"\r\n5,\r\n').map((r) => r.map((c) => c.text))).toEqual([['name', 'note'], ['Ann', 'a, "b"\nc'], ['5', '']]);
  expect(separated('a;b\n1;2,5')[1]!.map((c) => c.text)).toEqual(['1', '2,5']);
  expect(separated('')).toEqual([]);
});

test('LibreOffice, a book, a web page, RTF, a notebook and an archive', () => {
  const odt = openDocument('a.odt', zip({
    mimetype: 'application/vnd.oasis.opendocument.text',
    'content.xml': '<office:document-content><office:automatic-styles><style:style style:name="T1"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:text><text:h text:outline-level="2">Plan</text:h><text:p>So <text:span text:style-name="T1">much</text:span></text:p><text:list><text:list-item><text:p>one</text:p></text:list-item></text:list></office:text></office:body></office:document-content>',
  }));
  expect(odt).toEqual({ kind: 'blocks', blocks: [{ kind: 'text', level: 2, spans: [{ text: 'Plan' }] }, { kind: 'text', spans: [{ text: 'So ' }, { text: 'much', strong: true }] }, { kind: 'list', start: null, items: [{ blocks: [{ kind: 'text', spans: [{ text: 'one' }] }] }] }] });
  const ods = openDocument('a.ods', zip({
    mimetype: 'application/vnd.oasis.opendocument.spreadsheet',
    'content.xml': '<d:document-content><d:body><d:spreadsheet><t:table table:name="S"><t:table-row><t:table-cell table:number-columns-repeated="2"><x:p>a</x:p></t:table-cell><t:table-cell table:number-columns-repeated="16000"/></t:table-row><t:table-row table:number-rows-repeated="1048570"><t:table-cell/></t:table-row></t:table></d:spreadsheet></d:body></d:document-content>',
  }));
  expect(ods).toEqual({ kind: 'sheets', sheets: [{ name: 'S', rows: [[{ text: 'a' }, { text: 'a' }]] }] });
  const epub = openDocument('a.epub', zip({
    'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>',
    'OPS/book.opf': '<package><manifest><item id="b" href="t/2.xhtml"/><item id="a" href="t/1.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
    'OPS/t/1.xhtml': '<html><head><title>no</title></head><body><h1>One</h1></body></html>', 'OPS/t/2.xhtml': '<html><body><p>Two</p></body></html>',
  }));
  expect(epub?.kind === 'blocks' && epub.blocks.map((b) => said(b) || b.kind)).toEqual(['One', 'rule', 'Two']);
  expect(page(read('<ul><li>a<li>b</ul><p>x <b>y</b><br>z<script>alert("<p>")</script><p>&eacute;&amp;&#233; <img src="https://evil.co/x" alt="chart">', true))).toEqual([
    { kind: 'list', start: null, items: [{ blocks: [{ kind: 'text', spans: [{ text: 'a' }] }] }, { blocks: [{ kind: 'text', spans: [{ text: 'b' }] }] }] },
    { kind: 'text', spans: [{ text: 'x ' }, { text: 'y', strong: true }, { text: '\nz' }] },
    { kind: 'text', spans: [{ text: '&eacute;&é' }] },
    { kind: 'picture', alt: 'chart' },
  ]);
  expect(rich(String.raw`{\rtf1\ansi{\fonttbl{\f0 Arial;}}{\*\generator x;}Caf\'e9 {\b bold}\par \u8377?5\par}`)).toEqual([{ kind: 'text', spans: [{ text: 'Café ' }, { text: 'bold', strong: true }] }, { kind: 'text', spans: [{ text: '₹5' }] }]);
  expect(openDocument('a.ipynb', strToU8(JSON.stringify({ cells: [{ cell_type: 'markdown', source: ['# Hi'] }, { cell_type: 'code', source: 'print(1)', outputs: [{ text: ['1\n'] }] }] })))).toMatchObject({ blocks: [{ level: 1 }, { kind: 'code', language: 'python' }, { kind: 'code', text: '1' }] });
  expect(openDocument('a.zip', zip({ 'x/a.txt': 'hi', 'b.txt': 'b' }))).toEqual({ kind: 'names', names: ['x/a.txt', 'b.txt'] });
});

test('text in any writing, and what cannot be read says so', () => {
  expect(openDocument('a.txt', strToU8('नमस्ते'))).toEqual({ kind: 'code', language: '', text: 'नमस्ते' });
  expect(openDocument('a.txt', new Uint8Array([0xff, 0xfe, 0x68, 0, 0x69, 0]))).toMatchObject({ text: 'hi' });
  expect(openDocument('a.txt', new Uint8Array([0x43, 0x61, 0x66, 0xe9]))).toMatchObject({ text: 'Café' });
  expect(openDocument('a.json', strToU8('{"a":1}'))).toMatchObject({ language: 'json', text: '{\n  "a": 1\n}' });
  // An old Excel file under a new name.
  expect(openDocument('a.xlsx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBeNull();
  expect(openDocument('a.bin', new Uint8Array([1, 0, 2]))).toBeNull();
  expect([kindOf('A.PDF'), kindOf('a.HEIC'), kindOf('a.doc'), kindOf('noending'), kindOf('a.svg')]).toEqual(['pdf', 'picture', 'other', 'document', 'drawing']);
  expect([called('a.xlsx'), called('a.pptx'), called('a.rs'), called('a.zip')]).toEqual(['Spreadsheet', 'Presentation', 'Text', 'Archive']);
});

test('damaged and hostile files do not hold the app up', () => {
  const from = Date.now();
  for (const bad of ['<a'.repeat(20_000), '<a>'.repeat(50_000), '<p>'.repeat(20_000), '&'.repeat(50_000), '<a b="'.repeat(5000), '</a>'.repeat(20_000)]) {
    for (const html of [true, false]) expect(() => page(read(bad, html))).not.toThrow();
  }
  // It unpacks to 60 MB: more than the limit, so it is left out and not unpacked.
  const bomb = zipSync({ 'word/document.xml': new Uint8Array(60 * 1024 * 1024) });
  expect(openDocument('b.docx', bomb)).toEqual({ kind: 'blocks', blocks: [] });
  expect(Date.now() - from).toBeLessThan(6000);
});

test('a drawing that reaches outside itself is not drawn', () => {
  const svg = (inside: string) => `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg">${inside}</svg>`;
  for (const good of ['<path d="M0 0"/>', '<use href="#a"/>', '<image href="data:image/png;base64,AA"/>', '<rect fill="url(#g)"/>']) expect(ownDrawing(svg(good))).toMatch(/^<svg/);
  for (const bad of ['<image href="https://a.co/x"/>', "<image xlink:href='http://a.co'/>", '<image href="&#104;ttps://a.co"/>', '<script>1</script>', '<rect style="fill:url(https://a.co)"/>', '<style>@import "https://a.co"</style>', '<foreignObject/>']) expect(ownDrawing(svg(bad))).toBeNull();
  expect(ownDrawing('no')).toBeNull();
});
