/** A small reader of XML and of HTML as it is found: Hermes has neither. It never fails, and fetches nothing. */
export type Node = { tag: string; at: Record<string, string>; kids: (Node | string)[] };

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', deg: '°', rarr: '→', larr: '←', euro: '€', pound: '£',
};
export const decoded = (text: string) =>
  text.includes('&')
    ? text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|\w{2,8});/gi, (all, name: string) => {
        if (name[0] !== '#') return NAMED[name] ?? all;
        const code = name[1]!.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
    : text;

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'col', 'wbr', 'base', 'area', 'embed', 'track']);
/** In HTML the end of these is often left out: the next one of them ends it. */
const ENDS: Record<string, string[]> = { li: ['li'], p: ['p'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], option: ['option'], dt: ['dt', 'dd'], dd: ['dt', 'dd'] };
const NESTS: Record<string, string[]> = { li: ['ul', 'ol'], tr: ['table'], td: ['tr', 'table'], th: ['tr', 'table'], p: ['li', 'td', 'div', 'blockquote'], dt: ['dl'], dd: ['dl'], option: ['select'] };
const RAW = ['script', 'style'];

const local = (name: string) => name.slice(name.indexOf(':') + 1);

function attributes(text: string): Record<string, string> {
  const at: Record<string, string> = {};
  for (const m of text.matchAll(/([^\s=/"'<>]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) at[m[1]!] = decoded(m[2] ?? m[3] ?? m[4] ?? '');
  return at;
}

/** Elements lose their prefix (`w:p` is `p`); attributes keep theirs, since `id` and `r:id` stand side by side. */
export function read(source: string, html = false): Node {
  const root: Node = { tag: '', at: {}, kids: [] };
  const open: Node[] = [root];
  const top = () => open[open.length - 1]!;
  let at = 0;
  while (at < source.length) {
    const from = source.indexOf('<', at);
    if (from < 0 || from > at) {
      const text = source.slice(at, from < 0 ? undefined : from);
      if (text) top().kids.push(decoded(text));
    }
    if (from < 0) break;
    if (source.startsWith('<!--', from)) {
      const end = source.indexOf('-->', from + 4);
      at = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', from)) {
      const end = source.indexOf(']]>', from + 9);
      top().kids.push(source.slice(from + 9, end < 0 ? undefined : end));
      at = end < 0 ? source.length : end + 3;
      continue;
    }
    const next = source[from + 1] ?? '';
    if (!/[a-z/!?_]/i.test(next)) {
      top().kids.push('<');
      at = from + 1;
      continue;
    }
    // A `>` inside a quoted attribute does not end the tag.
    let end = from + 1;
    for (let quote = ''; end < source.length; end++) {
      const c = source[end]!;
      if (quote) quote = c === quote ? '' : quote;
      else if ((c === '"' || c === "'") && next !== '/') quote = c;
      else if (c === '>') break;
    }
    const inside = source.slice(from + 1, end);
    at = end + 1;
    if (next === '!' || next === '?') continue;
    const name = /^\/?([^\s/>]+)/.exec(inside)?.[1] ?? '';
    const tag = html ? name.toLowerCase() : local(name);
    if (next === '/') {
      for (let i = open.length - 1; i > 0; i--) {
        if (open[i]!.tag !== tag) continue;
        open.length = i;
        break;
      }
      continue;
    }
    if (html && ENDS[tag]) {
      for (let i = open.length - 1; i > 0 && !NESTS[tag]?.includes(open[i]!.tag); i--) {
        if (!ENDS[tag].includes(open[i]!.tag)) continue;
        open.length = i;
        break;
      }
    }
    const node: Node = { tag, at: attributes(inside.slice(name.length).replace(/\/$/, '')), kids: [] };
    top().kids.push(node);
    if (html && RAW.includes(tag)) {
      const stop = source.toLowerCase().indexOf(`</${tag}`, at);
      at = stop < 0 ? source.length : stop;
    }
    // Deeper than any document: what follows is kept beside it.
    if (!inside.endsWith('/') && !(html && VOID.has(tag)) && open.length < 200) open.push(node);
  }
  return root;
}

export const nodes = (node: Node | undefined): Node[] => (node?.kids ?? []).filter((k): k is Node => typeof k !== 'string');
export const child = (node: Node | undefined, tag: string): Node | undefined => nodes(node).find((k) => k.tag === tag);
export const children = (node: Node | undefined, tag: string): Node[] => nodes(node).filter((k) => k.tag === tag);
export const within = (node: Node | undefined, ...path: string[]): Node | undefined => path.reduce<Node | undefined>(child, node);
/** Every one inside, in the order of the document. */
export function all(node: Node | undefined, tag: string): Node[] {
  return nodes(node).flatMap((k) => (k.tag === tag ? [k] : all(k, tag)));
}
export const words = (node: Node | string | undefined): string => (!node ? '' : typeof node === 'string' ? node : node.kids.map(words).join(''));
