import type { Archive } from './archive';
import { all, child, children, type Node, read, words } from './xml';

/** `right`: a number, which reads best at the right. */
export type Cell = { text: string; right?: true; strong?: true };
/** `more`: rows that were left out. */
export type Sheet = { name: string; rows: Cell[][]; more?: number };

export const MOST_ROWS = 2000;
export const MOST_COLUMNS = 100;
/** Longer than this a sheet is mostly rows that would be left out. */
const MOST_XML = 20 * 1024 * 1024;

/** `BC12` is column 54. */
export const column = (name: string) => [...name.replace(/[^A-Z]/gi, '').toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export function letters(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

const BUILT_IN: Record<number, string> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'd/m/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy',
  18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'd/m/yyyy h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const decimals = new Map<number, Intl.NumberFormat>();

function grouped(whole: string, indian: boolean): string {
  if (!indian || whole.length <= 3) return whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',')},${whole.slice(-3)}`;
}

/** A number the way its cell shows it. What a format does beyond this is left out, never the number. */
export function shown(value: number, format: string | undefined, from1904 = false): string {
  if (!Number.isFinite(value)) return String(value);
  const parts = (format ?? '').split(';');
  const part = (value < 0 && parts[1] ? parts[1] : parts[0]) ?? '';
  const quoted = [...part.matchAll(/"([^"]*)"|\\(.)|\[\$([^\]-]*)[^\]]*\]/g)];
  const plain = part.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '');
  if (/^\[h+\]:mm(?::ss)?$/i.test(part)) {
    const seconds = Math.round(Math.abs(value) * 86_400);
    const hours = Math.floor(seconds / 3600);
    return `${value < 0 ? '-' : ''}${hours}:${pad(Math.floor(seconds / 60) % 60)}${/ss$/i.test(part) ? `:${pad(seconds % 60)}` : ''}`;
  }
  if (/[ymdhs]/i.test(plain) && !/[#0?]/.test(plain.replace(/\.0+/, ''))) {
    const at = new Date(Math.round((value - (from1904 ? 24107 : value < 60 ? 25568 : 25569)) * 86_400_000));
    if (Number.isNaN(at.getTime())) return String(value);
    const day = /[yd]/i.test(plain) || /mmm/i.test(plain);
    const time = /[hs]/i.test(plain);
    const [y, m, d] = [at.getUTCFullYear(), at.getUTCMonth(), !from1904 && Math.floor(value) === 60 ? 29 : at.getUTCDate()];
    const date = !/d/i.test(plain) ? `${MONTHS[m]} ${y}` : `${d} ${MONTHS[m]}${/y/i.test(plain) ? ` ${y}` : ''}`;
    return [day && date, time && `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}${/s/i.test(plain) ? `:${pad(at.getUTCSeconds())}` : ''}`].filter(Boolean).join(', ');
  }
  if (!/[0#]/.test(plain)) return String(Number.isInteger(value) ? value : Number(value.toPrecision(12)));
  if (/e\+/i.test(plain)) return value.toExponential(/\.(0+)/.exec(plain)?.[1]?.length ?? 0).toUpperCase();
  const percent = plain.includes('%');
  const thousands = /[#0?](,+)[^#0?]*$/.exec(plain)?.[1]?.length ?? 0;
  const scaled = Math.abs(percent ? value * 100 : value) / 1000 ** thousands;
  const most = Math.min(12, /\.([0#?]*)/.exec(plain)?.[1]?.length ?? 0);
  const least = Math.min(most, /\.(0*)/.exec(plain)?.[1]?.length ?? 0);
  let formatter = decimals.get(most);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: most });
    decimals.set(most, formatter);
  }
  if (!Number.isFinite(scaled)) return String(value);
  let [whole = '0', rest = ''] = formatter.format(scaled).split('.');
  rest = rest.padEnd(least, '0');
  whole = whole.padStart((plain.split('.')[0]?.match(/0/g) ?? []).length, '0');
  if (/[#0],[#0]/.test(plain)) whole = grouped(whole, /#,##,/.test(plain));
  const number = `${whole}${rest && `.${rest}`}${percent ? '%' : ''}`;
  const place = part.search(/[#0?]/);
  const signs = (wanted: (at: number) => boolean) => quoted.filter((q) => wanted(q.index)).map((q) => q[1] ?? q[2] ?? q[3] ?? '').join('');
  const currency = /^[^#0]*?([$€£₹¥])/.exec(plain)?.[1] ?? '';
  const away = value < 0 && !parts[1] ? '-' : value < 0 && plain.includes('(') ? '(' : value < 0 && plain.includes('-') ? '-' : '';
  return `${away}${signs((i) => i < place)}${currency}${number}${signs((i) => i > place)}${away === '(' ? ')' : ''}`;
}

/** Cuts empty rows and columns off the end. */
export function trimmed(rows: Cell[][]): Cell[][] {
  let last = rows.length;
  while (last && !rows[last - 1]!.some((c) => c.text)) last--;
  const wide = Math.max(0, ...rows.slice(0, last).map((r) => r.reduce((n, c, i) => (c.text ? i + 1 : n), 0)));
  return rows.slice(0, last).map((r) => Array.from({ length: wide }, (_, i) => r[i] ?? { text: '' }));
}

export function sheets(from: Archive): Sheet[] {
  const book = child(from.xml('xl/workbook.xml'), 'workbook');
  const links = from.links('xl/workbook.xml');
  const from1904 = ['1', 'true'].includes(child(book, 'workbookPr')?.at.date1904 ?? '');
  // Notes on how a word is pronounced stand beside the word.
  const spoken = (n: Node): string => (n.tag === 'rPh' ? '' : n.kids.map((k) => (typeof k === 'string' ? k : spoken(k))).join(''));
  const strings = children(child(from.xml('xl/sharedStrings.xml'), 'sst'), 'si').map(spoken);
  const look = child(from.xml('xl/styles.xml'), 'styleSheet');
  const formats = new Map(children(child(look, 'numFmts'), 'numFmt').map((f) => [Number(f.at.numFmtId), f.at.formatCode ?? '']));
  const heavy = children(child(look, 'fonts'), 'font').map((f) => !!child(f, 'b') && child(f, 'b')!.at.val !== '0');
  const styles = children(child(look, 'cellXfs'), 'xf').map((x) => {
    const id = Number(x.at.numFmtId ?? 0);
    return { format: formats.get(id) ?? BUILT_IN[id], strong: heavy[Number(x.at.fontId ?? 0)] };
  });

  function cell(c: Node): Cell {
    const style = styles[Number(c.at.s ?? 0)];
    const raw = words(child(c, 'v'));
    const strong = style?.strong ? { strong: true as const } : {};
    switch (c.at.t) {
      case 's':
        return { text: strings[Number(raw)] ?? '', ...strong };
      case 'inlineStr':
        return { text: child(c, 'is') ? spoken(child(c, 'is')!) : '', ...strong };
      case 'b':
        return { text: raw === '1' ? 'TRUE' : 'FALSE', ...strong };
      case 'str':
      case 'e':
      case 'd':
        return { text: raw, ...strong };
      default:
        return raw === '' ? { text: '' } : { text: shown(Number(raw), style?.format, from1904), right: true, ...strong };
    }
  }

  return children(child(book, 'sheets'), 'sheet')
    .filter((s) => !s.at.state || s.at.state === 'visible')
    .map((s): Sheet | null => {
      const text = from.text(links[s.at['r:id'] ?? ''] ?? '');
      const name = s.at.name ?? 'Sheet';
      if (!text) return null;
      // Cut before it is read: a sheet can have a million rows.
      let end = 0;
      for (let n = 0; n < MOST_ROWS && end >= 0; n++) {
        const next = text.indexOf('</row>', end);
        if (next < 0) break;
        end = next + 6;
      }
      const cut = end && text.indexOf('<row', end) >= 0;
      const source = (cut ? text.slice(0, end) : text).slice(0, MOST_XML);
      const total = Number(/<dimension[^>]*ref="(?:[A-Z]+\d+:)?[A-Z]+(\d+)"/.exec(text.slice(0, 4000))?.[1] ?? 0);
      const rows: Cell[][] = [];
      let seen = 0;
      let omitted = 0;
      for (const r of all(read(source), 'row')) {
        const at = Number(r.at.r ?? seen + 1) - 1;
        if (!Number.isSafeInteger(at) || at < 0) continue;
        seen = at + 1;
        if (at >= MOST_ROWS) {
          omitted++;
          continue;
        }
        while (rows.length <= at) rows.push([]);
        const row = rows[at]!;
        for (const c of children(r, 'c')) {
          const x = c.at.r ? column(c.at.r) : row.length;
          if (x < 0 || x >= MOST_COLUMNS) continue;
          while (row.length < x) row.push({ text: '' });
          row[x] = cell(c);
        }
      }
      const more = cut || source.length === MOST_XML ? Math.max(1, omitted, total - MOST_ROWS) : omitted;
      return { name, rows: trimmed(rows), ...(more ? { more } : {}) };
    })
    .filter((s) => s !== null);
}

const NUMBER = /^[-+]?[$€£₹]?\d[\d,]*(\.\d+)?%?$/;
/** Values with commas, semicolons or tabs between them. */
export function separated(text: string, tabs = false): Cell[][] {
  return separatedSheet(text, tabs).rows;
}

export function separatedSheet(text: string, tabs = false): Sheet {
  const marks = [',', ';', '\t', '|'];
  const counts = marks.map(() => 0);
  if (!tabs) {
    let quoted = false;
    for (const ch of text) {
      if (ch === '"') quoted = !quoted;
      if (quoted) continue;
      if (ch === '\n' || ch === '\r') break;
      const index = marks.indexOf(ch);
      if (index >= 0) counts[index]!++;
    }
  }
  const mark = tabs ? '\t' : marks[counts.indexOf(Math.max(...counts))]!;
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const add = (value: string) => row.length < MOST_COLUMNS && row.push({ text: value, ...(NUMBER.test(value) ? { right: true as const } : {}) });
  while (at <= text.length && rows.length < MOST_ROWS) {
    let value = '';
    if (text[at] === '"') {
      for (at++; at < text.length; at++) {
        if (text[at] !== '"') value += text[at];
        else if (text[at + 1] === '"') value += text[at++];
        else break;
      }
      at++;
    }
    const from = at;
    while (at < text.length && text[at] !== mark && text[at] !== '\n' && text[at] !== '\r') at++;
    add((value + text.slice(from, at)).trim());
    if (text[at] === mark) {
      at++;
      continue;
    }
    rows.push(row);
    row = [];
    if (text[at] === '\r' && text[at + 1] === '\n') at++;
    at++;
    if (at >= text.length) break;
  }
  return { name: '', rows: trimmed(rows), ...(at < text.length ? { more: 1 } : {}) };
}
