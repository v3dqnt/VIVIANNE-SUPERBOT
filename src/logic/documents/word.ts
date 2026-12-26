import type { Block, Item, Span } from '../markdown';
import type { Archive } from './archive';
import { child, children, type Node, nodes, within, words } from './xml';

const val = (node: Node | undefined) => node?.at['w:val'];
const on = (node: Node | undefined) => !!node && !['0', 'false', 'none'].includes(val(node) ?? '');

export type Listed = { level: number; ordered: boolean; blocks: Block[] };

/** Lines that each know how deep they are, as lists in lists. */
export function lists(lines: Listed[]): Block {
  const start = lines[0]!;
  const items: Item[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i++]!;
    const inner: Listed[] = [];
    while (i < lines.length && lines[i]!.level > start.level) inner.push(lines[i++]!);
    items.push({ blocks: [...line.blocks, ...(inner.length ? [lists(inner)] : [])] });
  }
  return { kind: 'list', start: start.ordered ? 1 : null, items };
}

/** Puts neighbouring list lines together, and leaves the rest as it is. */
export function gathered(all: (Block | Listed)[]): Block[] {
  const out: Block[] = [];
  let lines: Listed[] = [];
  const done = () => {
    if (lines.length) out.push(lists(lines));
    lines = [];
  };
  for (const one of all) {
    if (!('kind' in one)) {
      if (lines.length && (one.level < lines[0]!.level || (one.level === lines[0]!.level && one.ordered !== lines[0]!.ordered))) done();
      lines.push(one);
    } else {
      done();
      out.push(one);
    }
  }
  done();
  return out;
}

/** Neighbours that look the same become one: Word cuts a sentence into many. */
export function joined(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const span of spans) {
    const last = out.at(-1);
    const { text: _, ...how } = span;
    const { text: __, ...before } = last ?? { text: '' };
    if (last && JSON.stringify(how) === JSON.stringify(before)) last.text += span.text;
    else if (span.text) out.push({ ...span });
  }
  return out;
}

export function word(from: Archive): Block[] {
  const main = 'word/document.xml';
  const links = from.links(main);
  const styles = new Map(children(child(from.xml('word/styles.xml'), 'styles'), 'style').map((s) => [s.at['w:styleId'] ?? '', s]));
  const numbering = child(from.xml('word/numbering.xml'), 'numbering');
  const shapes = new Map(children(numbering, 'abstractNum').map((a) => [a.at['w:abstractNumId'], a]));
  const numbers = new Map(children(numbering, 'num').map((n) => [n.at['w:numId'], shapes.get(val(child(n, 'abstractNumId')))]));

  /** A style and those it is made from, nearest first. */
  function family(id: string | undefined): Node[] {
    const found: Node[] = [];
    for (let s = styles.get(id ?? ''); s && found.length < 12; s = styles.get(val(child(s, 'basedOn')) ?? '')) found.push(s);
    return found;
  }
  function heading(style: Node[], own: Node | undefined): number | undefined {
    for (const s of style) {
      const name = val(child(s, 'name')) ?? '';
      const level = /^heading (\d)/i.exec(name)?.[1];
      if (level) return Math.min(6, Number(level));
      if (/^title$/i.test(name)) return 1;
      if (/^subtitle$/i.test(name)) return 3;
    }
    const outline = Number(val(child(own, 'outlineLvl')) ?? 9);
    return outline < 6 ? outline + 1 : undefined;
  }

  function runs(parent: Node, how: Omit<Span, 'text'>, pictures: Block[]): Span[] {
    return nodes(parent).flatMap((n): Span[] => {
      switch (n.tag) {
        case 'r': {
          const look = child(n, 'rPr');
          const style: Omit<Span, 'text'> = {
            ...how,
            ...(on(child(look, 'b')) ? { strong: true } : {}),
            ...(on(child(look, 'i')) ? { em: true } : {}),
            ...(on(child(look, 'strike')) || on(child(look, 'dstrike')) ? { strike: true } : {}),
            ...(on(child(look, 'u')) && !how.link ? { under: true } : {}),
            ...(on(child(look, 'highlight')) ? { mark: true } : {}),
          };
          return on(child(look, 'vanish')) ? [] : runs(n, style, pictures);
        }
        case 't':
          return [{ ...how, text: words(n) }];
        case 'tab':
          return [{ ...how, text: '\t' }];
        case 'br':
        case 'cr':
          return n.at['w:type'] === 'page' ? [] : [{ ...how, text: '\n' }];
        case 'noBreakHyphen':
          return [{ ...how, text: '‑' }];
        case 'hyperlink': {
          const link = links[n.at['r:id'] ?? ''];
          return runs(n, /^https?:\/\//i.test(link ?? '') ? { ...how, link } : how, pictures);
        }
        case 'blip': {
          const data = from.picture(links[n.at['r:embed'] ?? '']);
          if (data) pictures.push({ kind: 'picture', alt: '', data });
          return [];
        }
        case 'imagedata': {
          const data = from.picture(links[n.at['r:id'] ?? '']);
          if (data) pictures.push({ kind: 'picture', alt: n.at['o:title'] ?? '', data });
          return [];
        }
        // The same thing twice, for new and for old readers.
        case 'AlternateContent':
          return runs(child(n, 'Choice') ?? child(n, 'Fallback') ?? { tag: '', at: {}, kids: [] }, how, pictures);
        case 'txbxContent':
          pictures.push(...body(n));
          return [];
        case 'oMath':
          return [{ ...how, text: words(n) }];
        case 'del':
        case 'moveFrom':
        case 'pPr':
        case 'rPr':
        case 'instrText':
          return [];
        default:
          return runs(n, how, pictures);
      }
    });
  }

  function paragraph(p: Node): (Block | Listed)[] {
    const props = child(p, 'pPr');
    const style = family(val(child(props, 'pStyle')));
    const pictures: Block[] = [];
    const spans = joined(runs(p, {}, pictures));
    const said = spans.some((s) => s.text.trim());
    const level = heading(style, props);
    const number = [props, ...style.map((s) => child(s, 'pPr'))].map((x) => child(x, 'numPr')).find((x) => x);
    const shape = number && level === undefined ? numbers.get(val(child(number, 'numId'))) : undefined;
    if (shape && said) {
      const own = Number(val(child(number, 'ilvl')) ?? 0);
      // Word's "List Bullet 2" is a list of its own that only stands further in.
      const depth = own || Math.max(0, Number(/^list .*(\d)$/i.exec(style.map((s) => val(child(s, 'name')) ?? '').find((n) => /^list /i.test(n)) ?? '')?.[1] ?? 1) - 1);
      const kind = val(child(children(shape, 'lvl').find((l) => l.at['w:ilvl'] === String(own)), 'numFmt'));
      return [{ level: depth, ordered: kind !== 'bullet' && kind !== 'none', blocks: [{ kind: 'text', spans }, ...pictures] }];
    }
    return [...(said ? [{ kind: 'text' as const, ...(level ? { level } : {}), spans }] : []), ...pictures];
  }

  function table(t: Node): Block[] {
    const rows = children(t, 'tr').map((r) =>
      children(r, 'tc').flatMap((c): Span[][] => {
        const at = child(c, 'tcPr');
        const lines = body(c).flatMap((b, i): Span[] => (b.kind === 'text' ? [...(i ? [{ text: '\n' }] : []), ...b.spans] : [{ text: `${i ? '\n' : ''}${asText([b])}` }]));
        const below = child(at, 'vMerge');
        const wide = Math.min(20, Number(val(child(at, 'gridSpan')) ?? 1) || 1);
        return [below && val(below) !== 'restart' ? [] : lines, ...Array.from({ length: wide - 1 }, () => [])];
      }),
    );
    const [head, ...rest] = rows;
    return head ? [{ kind: 'table', head, rows: rest }] : [];
  }

  function body(parent: Node | undefined): Block[] {
    const flat = (n: Node): (Block | Listed)[] => {
      if (n.tag === 'p') return paragraph(n);
      if (n.tag === 'tbl') return table(n);
      if (n.tag === 'sdt') return nodes(child(n, 'sdtContent')).flatMap(flat);
      return n.tag === 'ins' || n.tag === 'customXml' ? nodes(n).flatMap(flat) : [];
    };
    return gathered(nodes(parent).flatMap(flat));
  }

  return body(within(from.xml(main), 'document', 'body'));
}

const line = (spans: Span[]) => spans.map((s) => (s.link && s.link !== s.text ? `${s.text} (${s.link})` : s.text)).join('');

/** Blocks as plain Markdown, for a model to read. */
export function asText(blocks: Block[], indent = ''): string {
  return blocks
    .map((b): string => {
      switch (b.kind) {
        case 'text':
          return `${indent}${b.level ? `${'#'.repeat(b.level)} ` : ''}${line(b.spans)}`;
        case 'code':
          return `${indent}\`\`\`${b.language}\n${b.text}\n\`\`\``;
        case 'math':
          return `${indent}${b.text}`;
        case 'rule':
          return `${indent}---`;
        case 'picture':
          return `${indent}[Picture${b.alt ? `: ${b.alt}` : ''}]`;
        case 'quote':
          return asText(b.blocks, `${indent}> `);
        case 'fold':
          return `${indent}${line(b.title)}\n${asText(b.blocks, indent)}`;
        case 'table':
          return pipes([b.head, ...b.rows].map((r) => r.map(line)));
        case 'list':
          return b.items
            .map((item, i) => {
              const [first, ...rest] = item.blocks;
              const mark = item.checked === undefined ? (b.start === null ? '- ' : `${b.start + i}. `) : item.checked ? '- [x] ' : '- [ ] ';
              return `${indent}${mark}${first ? asText([first]) : ''}${rest.length ? `\n${asText(rest, `${indent}  `)}` : ''}`;
            })
            .join('\n');
      }
    })
    .join('\n\n');
}

export const pipes = (rows: string[][]) => rows.map((r) => `| ${r.map((c) => c.replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|')).join(' | ')} |`).join('\n');
