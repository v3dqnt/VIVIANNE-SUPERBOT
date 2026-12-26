import { clean, fields } from './card';

/** Reads JSON that may have been cut off: what was whole before the cut is kept. */
export function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Up to the last value that is whole, with what was still open closed after it.
  }
  const open: string[] = [];
  let quoted = false;
  let good = '';
  let end = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      open.pop();
      [end, good] = [i + 1, open.toReversed().join('')];
    } else if (c === ',') [end, good] = [i, open.toReversed().join('')];
  }
  try {
    return JSON.parse(text.slice(0, end) + good);
  } catch {
    return null;
  }
}

const SAYS = ['displayName', 'full_name', 'name', 'login', 'emailAddress', 'address', 'email', 'dateTime', 'date', 'title', 'plain_text', 'text', 'content', 'value'];
/** The words in a value, however the app wraps them. */
export function say(value: unknown, deep = 0): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (deep > 3) return '';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => say(v, deep + 1)).filter(Boolean).join(fields(value[0])?.plain_text !== undefined ? '' : ', ');
  const v = fields(value);
  for (const key of v ? SAYS : []) {
    const said = say(v![key], deep + 1);
    if (said) return said;
  }
  return '';
}

/** What is at `a.b.0`, or nothing. */
export function at(value: unknown, path: string): unknown {
  let here: unknown = value;
  for (const key of path.split('.')) here = here && typeof here === 'object' ? (here as Record<string, unknown>)[key] : undefined;
  return here;
}
/** The words of the first of these places that has any. */
export function first(value: unknown, paths: readonly string[]): string {
  for (const path of paths) {
    const said = say(at(value, path)).trim();
    if (said) return said;
  }
  return '';
}

/** A moment, as any of these apps writes one. */
export function when(value: string): { at: number; day?: true } | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return { at: new Date(y!, m! - 1, d).getTime(), day: true };
  }
  if (/^\d{10}(\.\d+)?$/.test(value)) return { at: Number(value) * 1000 };
  if (/^\d{13}$/.test(value)) return { at: Number(value) };
  // Outlook writes seven digits of a second, and leaves out that it means UTC only in one place.
  const time = Date.parse(value.replace(/(\.\d{3})\d+/, '$1'));
  return Number.isNaN(time) ? null : { at: time };
}

const LETTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', zwnj: '', zwj: '', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', mdash: '—', ndash: '-', bull: '•', copy: '©', reg: '®', middot: '·' };
/** The words of a mail or a page, without its tags. */
export function wordsOf(html: string): string {
  const bare = /<[a-z!/][^>]*>/i.test(html)
    ? html
        .replace(/<(style|script|head|title)\b[\s\S]*?(?:<\/\1>|$)/gi, ' ')
        .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
        .replace(/[ \t\r\n]+/g, ' ')
        .replace(/<li\b[^>]*>/gi, '\n• ')
        .replace(/<br\s*\/?>|<\/(?:p|div|tr|h[1-6]|li|table|blockquote)>/gi, '\n')
        .replace(/<[^>]*(?:>|$)/g, '')
    : html;
  return clean(
    bare
      .replace(/&#(x?)([0-9a-f]{1,6});/gi, (_, hex: string, n: string) => {
        const code = parseInt(n, hex ? 16 : 10);
        return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
      })
      .replace(/&([a-z]+);/gi, (all, name: string) => LETTERS[name.toLowerCase()] ?? all),
  )
    .replace(/[ \t\u00a0\u2007-\u200a]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
