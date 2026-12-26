import type { Block, Span } from '../markdown';
import type { Cell, Sheet } from './sheets';
import type { Node } from './xml';
import { strFromU8 } from 'fflate';

import { markdown } from '../markdown';
import { type Archive, archive, resolve } from './archive';
import { page } from './page';
import { letters, separated, sheets, trimmed } from './sheets';
import { type Deck, slides } from './slides';
import { asText, gathered, joined, type Listed, pipes, word } from './word';
import { all, child, children, nodes, read, within } from './xml';

/** What is in a file, ready to be shown or given to a model as text. */
export type Doc =
  | { kind: 'blocks'; blocks: Block[] }
  | { kind: 'sheets'; sheets: Sheet[] }
  | { kind: 'slides'; deck: Deck }
  | { kind: 'code'; language: string; text: string }
  | { kind: 'names'; names: string[] };

/** What the app shows a file as. `other` goes to another app. */
export type Kind = 'picture' | 'drawing' | 'pdf' | 'sound' | 'video' | 'document' | 'other';

const PICTURES = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif'];
const SOUNDS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'amr'];
const VIDEOS = ['mp4', 'm4v', 'webm', 'mkv', 'mov', '3gp'];
const SHEETS = ['xlsx', 'xlsm', 'xltx', 'ods', 'csv', 'tsv'];
const DECKS = ['pptx', 'pptm', 'ppsx', 'potx', 'odp'];
/** Files the app cannot read inside, so nobody takes them for text. */
const CLOSED = ['doc', 'xls', 'ppt', 'xlsb', 'rar', '7z', 'exe', 'dmg', 'iso', 'psd', 'ai', 'sqlite', 'db', 'pages', 'numbers', 'key', 'tar', 'gz', 'ttf', 'otf', 'woff', 'woff2'];
const ZIPS = ['zip', 'jar', 'apk', 'cbz'];

export const ending = (name: string) => (name.includes('.') ? name.toLowerCase().split('.').pop()! : '');

export function kindOf(name: string): Kind {
  const end = ending(name);
  if (PICTURES.includes(end)) return 'picture';
  if (end === 'svg') return 'drawing';
  if (end === 'pdf') return 'pdf';
  if (SOUNDS.includes(end)) return 'sound';
  if (VIDEOS.includes(end)) return 'video';
  return CLOSED.includes(end) ? 'other' : 'document';
}

/** What a file is, in a word. */
export function called(name: string): string {
  const end = ending(name);
  if (SHEETS.includes(end) || end === 'xls' || end === 'xlsb') return 'Spreadsheet';
  if (DECKS.includes(end) || end === 'ppt') return 'Presentation';
  if (['docx', 'docm', 'dotx', 'odt', 'rtf', 'doc', 'md', 'markdown', 'txt'].includes(end)) return 'Document';
  if (end === 'epub') return 'Book';
  if (ZIPS.includes(end) || ['rar', '7z', 'tar', 'gz'].includes(end)) return 'Archive';
  const kind = kindOf(name);
  return { picture: 'Picture', drawing: 'Drawing', pdf: 'PDF', sound: 'Sound', video: 'Video', document: 'Text', other: 'File' }[kind];
}

const LANGUAGES: Record<string, string> = { ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript', mjs: 'javascript', py: 'python', rs: 'rust', rb: 'ruby', kt: 'kotlin', sh: 'bash', yml: 'yaml', cs: 'csharp', h: 'c', hpp: 'cpp', cc: 'cpp', txt: '', log: '', patch: 'diff' };

/** Text, if that is what the bytes are. */
export function plain(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return utf16(bytes.subarray(2), 1);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return utf16(bytes.subarray(2), 0);
  if (bytes.subarray(0, 4096).includes(0)) return null;
  const text = strFromU8(bytes).replace(/^\ufeff/, '');
  if (!text.includes('\ufffd')) return text;
  // Older Windows programs write a byte for each letter.
  const letters = strFromU8(bytes, true);
  return /[\u0001-\u0008\u000e-\u001a]/.test(letters.slice(0, 4096)) ? null : letters;
}
/** `high` is where in a pair the high byte stands. */
function utf16(bytes: Uint8Array, high: 0 | 1): string {
  let text = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) text += String.fromCharCode(bytes[i + high]! * 256 + bytes[i + 1 - high]!);
  return text;
}

/** `null`: there is nothing here the app can read. It throws when a file is damaged. */
export function openDocument(name: string, bytes: Uint8Array): Doc | null {
  const end = ending(name);
  if (CLOSED.includes(end)) return null;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5)) return packed(archive(bytes));
  // An Office file with a password, or one of the old kind under a new name.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return null;
  const text = plain(bytes);
  if (text === null) return null;
  switch (end) {
    case 'csv':
    case 'tsv':
      return { kind: 'sheets', sheets: [{ name: '', rows: separated(text, end === 'tsv') }] };
    case 'md':
    case 'markdown':
      return { kind: 'blocks', blocks: markdown(text) };
    case 'html':
    case 'htm':
    case 'xhtml':
      return { kind: 'blocks', blocks: page(read(text, true)) };
    case 'rtf':
      return { kind: 'blocks', blocks: rich(text) };
    case 'ipynb':
      return notebook(text) ?? { kind: 'code', language: 'json', text };
    case 'json':
      return { kind: 'code', language: 'json', text: tidy(text) };
    default:
      return { kind: 'code', language: LANGUAGES[end] ?? end, text };
  }
}

function tidy(text: string): string {
  if (text.length > 400_000 || text.trim().includes('\n')) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** By what is inside, not by the name: a name can say anything. */
function packed(from: Archive): Doc {
  const has = (name: string) => from.names.includes(name);
  if (has('word/document.xml')) return { kind: 'blocks', blocks: word(from) };
  if (has('xl/workbook.xml')) return { kind: 'sheets', sheets: sheets(from) };
  if (has('ppt/presentation.xml')) return { kind: 'slides', deck: slides(from) };
  if (has('META-INF/container.xml')) return { kind: 'blocks', blocks: book(from) };
  if (has('content.xml') && from.text('mimetype').includes('opendocument')) return openOffice(from);
  return { kind: 'names', names: from.names };
}

const MOST_CHAPTERS = 60;
function book(from: Archive): Block[] {
  const name = all(from.xml('META-INF/container.xml'), 'rootfile')[0]?.at['full-path'] ?? '';
  const root = nodes(from.xml(name))[0];
  const files = new Map(children(child(root, 'manifest'), 'item').map((i) => [i.at.id, resolve(name, i.at.href ?? '')]));
  return children(child(root, 'spine'), 'itemref')
    .slice(0, MOST_CHAPTERS)
    .flatMap((i, n) => {
      const file = files.get(i.at.idref) ?? '';
      const blocks = page(read(from.text(file), true), (src) => from.picture(resolve(file, src)));
      return blocks.length && n ? [{ kind: 'rule' as const }, ...blocks] : blocks;
    });
}

/** LibreOffice's own files. */
function openOffice(from: Archive): Doc {
  const root = child(from.xml('content.xml'), 'document-content');
  const body = child(root, 'body');
  const looks = new Map(children(child(root, 'automatic-styles'), 'style').map((s) => [s.at['style:name'], child(s, 'text-properties')?.at ?? {}]));
  const spans = (n: Node, how: Omit<Span, 'text'> = {}): Span[] =>
    n.kids.flatMap((k): Span[] => {
      if (typeof k === 'string') return [{ ...how, text: k }];
      if (k.tag === 's') return [{ ...how, text: ' '.repeat(Math.min(80, Number(k.at['text:c'] ?? 1))) }];
      if (k.tag === 'tab') return [{ ...how, text: '\t' }];
      if (k.tag === 'line-break') return [{ ...how, text: '\n' }];
      if (k.tag === 'note' || k.tag === 'annotation') return [];
      const look = looks.get(k.at['text:style-name']) ?? {};
      const href = k.tag === 'a' ? k.at['xlink:href'] : undefined;
      return spans(k, { ...how, ...(look['fo:font-weight'] === 'bold' ? { strong: true } : {}), ...(look['fo:font-style'] === 'italic' ? { em: true } : {}), ...(/^https?:\/\//.test(href ?? '') ? { link: href } : {}) });
    });
  const table = (t: Node): Cell[][] =>
    all(t, 'table-row').flatMap((r) => {
      const row = nodes(r).filter((c) => /table-cell$/.test(c.tag)).flatMap((c) => {
        const cell: Cell = { text: children(c, 'p').map((p) => spans(p).map((s) => s.text).join('')).join('\n'), ...(['float', 'currency', 'percentage'].includes(c.at['office:value-type'] ?? '') ? { right: true as const } : {}) };
        return Array.from({ length: Math.min(cell.text ? 100 : 30, Number(c.at['table:number-columns-repeated'] ?? 1)) }, () => cell);
      });
      return Array.from({ length: Math.min(row.some((c) => c.text) ? 500 : 5, Number(r.at['table:number-rows-repeated'] ?? 1)) }, () => row);
    });
  const flow = (n: Node, depth = -1): (Block | Listed)[] =>
    nodes(n).flatMap((k): (Block | Listed)[] => {
      if (k.tag === 'h' || k.tag === 'p') {
        const text = joined(spans(k));
        const pictures = all(k, 'image').flatMap((i): Block[] => {
          const data = from.picture(i.at['xlink:href']);
          return data ? [{ kind: 'picture', alt: '', data }] : [];
        });
        const said: Block[] = text.some((s) => s.text.trim()) ? [{ kind: 'text', ...(k.tag === 'h' ? { level: Math.min(6, Number(k.at['text:outline-level'] ?? 1)) } : {}), spans: text }] : [];
        return depth >= 0 && said.length ? [{ level: depth, ordered: false, blocks: [...said, ...pictures] }] : [...said, ...pictures];
      }
      if (k.tag === 'list') return flow(k, depth + 1);
      if (k.tag === 'table') {
        const [head = [], ...rows] = trimmed(table(k)).map((r) => r.map((c): Span[] => [{ text: c.text }]));
        return head.length ? [{ kind: 'table', head, rows }] : [];
      }
      if (k.tag === 'image') {
        const data = from.picture(k.at['xlink:href']);
        return data ? [{ kind: 'picture', alt: '', data }] : [];
      }
      return ['notes', 'forms', 'annotation', 'sequence-decls'].includes(k.tag) ? [] : flow(k, depth);
    });
  const calc = child(body, 'spreadsheet');
  if (calc) return { kind: 'sheets', sheets: children(calc, 'table').map((t) => ({ name: t.at['table:name'] ?? 'Sheet', rows: trimmed(table(t)) })) };
  const show = child(body, 'presentation');
  if (show) return { kind: 'blocks', blocks: children(show, 'page').flatMap((p, i) => [...(i ? [{ kind: 'rule' as const }] : []), ...gathered(flow(p))]) };
  return { kind: 'blocks', blocks: gathered(flow(within(body, 'text') ?? { tag: '', at: {}, kids: [] })) };
}

/** The words of an RTF file, with bold and italic. */
export function rich(source: string): Block[] {
  type Look = { strong?: true; em?: true; hidden?: true; skip: number };
  const kept: Look[] = [];
  let look: Look = { skip: 1 };
  let line: Span[] = [];
  const out: Block[] = [];
  const add = (text: string) => {
    if (!look.hidden && text) line.push({ text, ...(look.strong ? { strong: true } : {}), ...(look.em ? { em: true } : {}) });
  };
  const done = () => {
    const spans = joined(line);
    if (spans.some((s) => s.text.trim())) out.push({ kind: 'text', spans });
    line = [];
  };
  let left = 0;
  const pattern = /\\([a-z]+)(-?\d+)? ?|\\'([\da-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)|[\r\n]+/gi;
  for (const [, name, number, byte, sign, brace, text] of source.matchAll(pattern)) {
    if (brace === '{') kept.push({ ...look });
    else if (brace === '}') look = kept.pop() ?? look;
    else if (name) {
      const off = number === '0';
      if (['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'themedata', 'datastore', 'listtable', 'listoverridetable', 'fldinst'].includes(name)) look.hidden = true;
      else if (name === 'b') look = { ...look, strong: off ? undefined : true };
      else if (name === 'i') look = { ...look, em: off ? undefined : true };
      else if (name === 'plain') look = { ...look, strong: undefined, em: undefined };
      else if (name === 'uc') look.skip = Number(number ?? 1);
      else if (name === 'par' || name === 'sect' || name === 'row') done();
      else if (name === 'line') add('\n');
      else if (name === 'tab' || name === 'cell') add('\t');
      else if (name === 'u') {
        add(String.fromCharCode((Number(number) + 65536) % 65536));
        left = look.skip;
      }
    } else if (byte) {
      if (left > 0) left--;
      else add(String.fromCharCode(parseInt(byte, 16)));
    } else if (sign === '*') look.hidden = true;
    else if (sign) add(sign === '~' ? ' ' : /[\\{}]/.test(sign) ? sign : '');
    else if (text) {
      add(text.slice(left));
      left = 0;
    }
  }
  done();
  return out;
}

function notebook(text: string): Doc | null {
  type Out = { text?: string | string[]; data?: Record<string, string | string[]>; ename?: string; evalue?: string };
  type Made = { cells?: { cell_type?: string; source?: string | string[]; outputs?: Out[] }[]; metadata?: { language_info?: { name?: string } } };
  let made: Made;
  try {
    made = JSON.parse(text) as Made;
  } catch {
    return null;
  }
  if (!Array.isArray(made?.cells)) return null;
  const whole = (s: string | string[] | undefined) => (Array.isArray(s) ? s.join('') : (s ?? ''));
  const language = made.metadata?.language_info?.name ?? 'python';
  return {
    kind: 'blocks',
    blocks: made.cells.flatMap((c): Block[] => {
      if (c.cell_type === 'markdown') return markdown(whole(c.source));
      const code: Block[] = whole(c.source).trim() ? [{ kind: 'code', language: c.cell_type === 'code' ? language : '', text: whole(c.source) }] : [];
      return [...code, ...(c.outputs ?? []).flatMap((o): Block[] => {
        const png = o.data?.['image/png'];
        if (png) return [{ kind: 'picture', alt: 'Result', data: `data:image/png;base64,${whole(png).replace(/\s/g, '')}` }];
        const said = whole(o.text ?? o.data?.['text/plain']) || [o.ename, o.evalue].filter(Boolean).join(': ');
        return said.trim() ? [{ kind: 'code', language: 'output', text: said.trimEnd() }] : [];
      })];
    }),
  };
}

/** The same for a model: Markdown, with cells where a formula or a question may point to them. */
export function documentText(doc: Doc): string {
  switch (doc.kind) {
    case 'blocks':
      return asText(doc.blocks);
    case 'code':
      return doc.text;
    case 'names':
      return `Files inside:\n${doc.names.map((n) => `- ${n}`).join('\n')}`;
    case 'slides':
      return doc.deck.slides.map((s, i) => [`# Slide ${i + 1}`, asText(s.blocks), s.notes && `Notes: ${s.notes}`].filter(Boolean).join('\n\n')).join('\n\n');
    case 'sheets':
      return doc.sheets
        .map((s) => {
          const wide = s.rows[0]?.length ?? 0;
          const rows = s.rows.flatMap((r, i) => (r.some((c) => c.text) ? [[String(i + 1), ...r.map((c) => c.text)]] : []));
          return [s.name && `# Sheet: ${s.name}`, pipes([['', ...Array.from({ length: wide }, (_, i) => letters(i))], ...rows]), s.more && `[${s.more} more rows are left out.]`].filter(Boolean).join('\n\n');
        })
        .join('\n\n');
  }
}

