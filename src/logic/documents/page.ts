import type { Block, Item, Span } from '../markdown';
import { joined } from './word';
import { all, child, children, type Node, nodes, words } from './xml';

type How = Omit<Span, 'text'>;
type Find = (src: string) => string | undefined;
const HOW: Record<string, How> = {
  b: { strong: true }, strong: { strong: true }, i: { em: true }, em: { em: true }, cite: { em: true }, s: { strike: true }, del: { strike: true }, strike: { strike: true },
  u: { under: true }, ins: { under: true }, mark: { mark: true }, code: { code: true }, kbd: { code: true }, samp: { code: true }, tt: { code: true },
};
const HIDDEN = ['head', 'script', 'style', 'template', 'noscript', 'svg', 'iframe', 'object', 'title', 'meta', 'link'];
const BLOCKS = ['address', 'article', 'aside', 'blockquote', 'body', 'dd', 'details', 'div', 'dl', 'dt', 'figure', 'figcaption', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'html', 'img', 'image', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul'];

/** A web page or a chapter of a book. Nothing it names is fetched: `picture` gives only what came with it. */
export function page(root: Node, picture: Find = () => undefined): Block[] {
  function inline(kids: Node['kids'], how: How): Span[] {
    return kids.flatMap((k): Span[] => {
      if (typeof k === 'string') return [{ ...how, text: k.replace(/\s+/g, ' ') }];
      if (HIDDEN.includes(k.tag)) return [];
      if (k.tag === 'br') return [{ ...how, text: '\n' }];
      const link = k.tag === 'a' && /^https?:\/\//i.test(k.at.href ?? '') ? { link: k.at.href } : {};
      return inline(k.kids, { ...how, ...HOW[k.tag], ...link });
    });
  }
  const text = (spans: Span[], level?: number): Block[] => {
    const clean = joined(spans);
    if (clean[0]) clean[0].text = clean[0].text.trimStart();
    if (clean.length) clean.at(-1)!.text = clean.at(-1)!.text.trimEnd();
    return clean.some((s) => s.text.trim()) ? [{ kind: 'text', ...(level ? { level } : {}), spans: clean }] : [];
  };
  const deep = (n: Node): boolean => nodes(n).some((k) => BLOCKS.includes(k.tag) || deep(k));

  function flow(kids: Node['kids']): Block[] {
    const out: Block[] = [];
    let line: Node['kids'] = [];
    const done = () => {
      out.push(...text(inline(line, {})));
      line = [];
    };
    for (const k of kids) {
      if (typeof k === 'string' || (!BLOCKS.includes(k.tag) && !deep(k))) line.push(k);
      else {
        done();
        out.push(...block(k));
      }
    }
    done();
    return out;
  }

  function block(n: Node): Block[] {
    const level = /^h([1-6])$/.exec(n.tag)?.[1];
    if (level) return text(inline(n.kids, {}), Number(level));
    switch (n.tag) {
      case 'hr':
        return [{ kind: 'rule' }];
      case 'pre':
        return [{ kind: 'code', language: /language-([\w+#-]+)/.exec(all(n, 'code')[0]?.at.class ?? '')?.[1] ?? '', text: words(n).replace(/^\n|\n$/g, '') }];
      case 'blockquote':
        return [{ kind: 'quote', blocks: flow(n.kids) }];
      case 'img':
      case 'image': {
        const data = picture(n.at.src ?? n.at['xlink:href'] ?? n.at.href ?? '');
        return data || n.at.alt ? [{ kind: 'picture', alt: n.at.alt ?? '', ...(data ? { data } : {}) }] : [];
      }
      case 'ul':
      case 'ol': {
        const items = children(n, 'li').map((li): Item => ({ blocks: flow(li.kids) }));
        return items.length ? [{ kind: 'list', start: n.tag === 'ol' ? Number(n.at.start ?? 1) || 1 : null, items }] : [];
      }
      case 'details':
        return [{ kind: 'fold', title: joined(inline(child(n, 'summary')?.kids ?? ['Details'], {})), blocks: flow(n.kids.filter((k) => typeof k === 'string' || k.tag !== 'summary')) }];
      case 'table': {
        const rows = all(n, 'tr').map((r) => nodes(r).filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => joined(inline(c.kids, {})).map((s) => ({ ...s, text: s.text.trim() ? s.text : ' ' }))));
        return rows.length ? [{ kind: 'table', head: rows[0]!, rows: rows.slice(1) }] : [];
      }
      default:
        return HIDDEN.includes(n.tag) ? [] : flow(n.kids);
    }
  }
  return flow(root.kids);
}
