import { Marked, type Token, type Tokens } from 'marked';

import { lowered, math, raised } from './math';

/** `link` is the whole address, always `https` or `http`. */
export type Span = { text: string; strong?: true; em?: true; strike?: true; under?: true; mark?: true; code?: true; link?: string };
export type Side = 'left' | 'center' | 'right' | null;
export const NOTES = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type Item = { checked?: boolean; blocks: Block[] };
export type Block =
  | { kind: 'text'; level?: number; spans: Span[] }
  | { kind: 'code'; language: string; text: string }
  | { kind: 'list'; start: number | null; items: Item[] }
  /** `note`: what kind of notice it is, when it is one. */
  | { kind: 'quote'; note?: (typeof NOTES)[number]; blocks: Block[] }
  | { kind: 'table'; head: Span[][]; rows: Span[][][]; sides?: Side[] }
  | { kind: 'math'; text: string }
  /** `data` came with the file it is in. `link` is only an address: a picture there is asked for by the person. */
  | { kind: 'picture'; alt: string; data?: string; link?: string }
  | { kind: 'fold'; title: Span[]; blocks: Block[] }
  | { kind: 'rule' };

/** Longer than any reply is meant to be. It is shown as it came. */
const MOST = 100_000;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const readable = (text: string) => text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => NAMED[name]!);

/** The few HTML tags that say how words look. Any other stays the text it is. */
const TAGS: Record<string, Omit<Span, 'text'>> = {
  b: { strong: true }, strong: { strong: true }, i: { em: true }, em: { em: true }, s: { strike: true }, del: { strike: true }, u: { under: true }, ins: { under: true }, mark: { mark: true }, kbd: { code: true }, code: { code: true },
};
const SMALL: Record<string, (text: string) => string> = { sup: raised, sub: lowered };

/** Money has the same sign: it is a formula only when it looks like one. */
const FORMULA = /^\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<!\s)\$(?![\d\w])/;
const formula = (text: string) => /[\\^_={}<>]/.test(text) || /^[a-zA-Z]$/.test(text);

const reader = new Marked({
  extensions: [
    {
      name: 'mathBlock',
      level: 'block',
      start: (src) => /(^|\n)\s*(\$\$|\\\[)/.exec(src)?.index,
      tokenizer(src) {
        const found = /^\s*\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src) ?? /^\s*\\\[([\s\S]+?)\\\][ \t]*(?:\n|$)/.exec(src);
        return found ? { type: 'mathBlock', raw: found[0], text: found[1]! } : undefined;
      },
    },
    {
      name: 'math',
      level: 'inline',
      start: (src) => /\$|\\\(/.exec(src)?.index,
      tokenizer(src) {
        const found = /^\\\(([\s\S]+?)\\\)/.exec(src) ?? /^\$\$([^$\n]+)\$\$/.exec(src) ?? FORMULA.exec(src);
        return found && (src[0] === '\\' || src[1] === '$' || formula(found[1]!)) ? { type: 'math', raw: found[0], text: found[1]! } : undefined;
      },
    },
    {
      name: 'footnote',
      level: 'block',
      start: (src) => /(^|\n)\[\^[^\]\s]+\]:/.exec(src)?.index,
      tokenizer(src) {
        const found = /^\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n(?: {2,}|\t)[^\n]+)*)(?:\n|$)/.exec(src);
        return found ? { type: 'footnote', raw: found[0], name: found[1]!, tokens: this.lexer.inlineTokens(found[2]!.replace(/\n\s+/g, ' ')) } : undefined;
      },
    },
    {
      name: 'footnoteRef',
      level: 'inline',
      start: (src) => /\[\^/.exec(src)?.index,
      tokenizer(src) {
        const found = /^\[\^([^\]\s]+)\]/.exec(src);
        return found ? { type: 'footnoteRef', raw: found[0], text: found[1]! } : undefined;
      },
    },
  ],
});

function address(href: string): string | undefined {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function spans(tokens: Token[] | undefined, how: Omit<Span, 'text'> = {}): Span[] {
  const list = tokens ?? [];
  const out: Span[] = [];
  for (let i = 0; i < list.length; i++) {
    const token = list[i]!;
    const tag = token.type === 'html' ? /^<(\w+)\s*(\/?)>$/.exec(token.raw.trim()) : null;
    const name = tag?.[1]!.toLowerCase() ?? '';
    if (name === 'br') {
      out.push({ ...how, text: '\n' });
      continue;
    }
    if (TAGS[name] || SMALL[name]) {
      const end = list.findIndex((t, at) => at > i && t.type === 'html' && t.raw.trim().toLowerCase() === `</${name}>`);
      if (end > i) {
        const inner = spans(list.slice(i + 1, end), { ...how, ...TAGS[name] });
        out.push(...(SMALL[name] ? inner.map((s) => ({ ...s, text: SMALL[name]!(s.text) })) : inner));
        i = end;
        continue;
      }
    }
    out.push(...span(token, how));
  }
  return out;
}

function span(token: Token, how: Omit<Span, 'text'>): Span[] {
    switch (token.type) {
      case 'strong':
        return spans(token.tokens, { ...how, strong: true });
      case 'em':
        return spans(token.tokens, { ...how, em: true });
      case 'del':
        return spans(token.tokens, { ...how, strike: true });
      case 'codespan':
        return [{ ...how, code: true, text: token.text }];
      case 'br':
        return [{ ...how, text: '\n' }];
      case 'link': {
        const link = address(token.href);
        // What cannot be opened is shown as it was written.
        return link ? spans(token.tokens, { ...how, link }) : [{ ...how, text: token.raw }];
      }
      // Never loaded: asking for a picture would tell its owner that this was read, and anything written in its address.
      case 'image': {
        const link = address(token.href);
        return [{ ...how, ...(link && !how.link ? { link } : {}), text: readable(token.text) || 'Picture' }];
      }
      case 'math':
        return [{ ...how, text: math(token.text) }];
      case 'footnoteRef':
        return [{ ...how, text: raised(token.text) }];
      case 'checkbox':
        return [];
      case 'text':
      case 'escape':
        return 'tokens' in token && token.tokens?.length ? spans(token.tokens, how) : [{ ...how, text: readable(token.text) }];
      // HTML above all: the characters it is.
      default:
        return token.raw ? [{ ...how, text: token.raw }] : [];
    }
}

/** Pictures stand by themselves, between the words around them. */
function pictured(tokens: Token[]): Block[] {
  const out: Block[] = [];
  let line: Token[] = [];
  const done = () => {
    const said = spans(line);
    if (said.some((s) => s.text.trim())) out.push({ kind: 'text', spans: said });
    line = [];
  };
  for (const token of tokens) {
    const link = token.type === 'image' ? address(token.href) : undefined;
    if (!link) line.push(token);
    else {
      done();
      out.push({ kind: 'picture', alt: readable(token.type === 'image' ? token.text : ''), link });
    }
  }
  done();
  return out;
}

/** `[!NOTE]` in its first line makes a quote a notice. */
function quote(inside: Block[]): Block {
  const first = inside[0];
  const span = first?.kind === 'text' ? first.spans[0] : undefined;
  const mark = /^\[!(\w+)\]\s*/.exec(span?.text ?? '');
  const note = NOTES.find((n) => n === mark?.[1]?.toLowerCase());
  if (!note || first?.kind !== 'text') return { kind: 'quote', blocks: inside };
  const left = [{ ...span!, text: span!.text.slice(mark![0].length) }, ...first.spans.slice(1)];
  return { kind: 'quote', note, blocks: [...(left.some((s) => s.text.trim()) ? [{ ...first, spans: left }] : []), ...inside.slice(1)] };
}

/** From `<details>` to its end is one block that opens. */
function folded(tokens: Token[]): (Token | Block)[] {
  const from = tokens.findIndex((t) => t.type === 'html' && /^<details/i.test(t.raw.trim()));
  if (from < 0) return tokens;
  const end = tokens.findIndex((t, i) => i >= from && t.type === 'html' && /<\/details>\s*$/i.test(t.raw));
  const until = end < 0 ? tokens.length : end;
  const opening = tokens[from]!.raw;
  const title = /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(opening)?.[1]?.replace(/<[^>]+>/g, '').trim() || 'Details';
  const rest = opening.replace(/<summary[^>]*>[\s\S]*?<\/summary>/i, '').replace(/<\/?(details|summary)[^>]*>/gi, '').trim();
  const inside = until === from ? [] : blocks(tokens.slice(from + 1, until));
  const fold: Block = { kind: 'fold', title: spans(reader.Lexer.lexInline(title)), blocks: [...(rest ? blocks(reader.lexer(rest)) : []), ...inside] };
  return [...tokens.slice(0, from), fold, ...folded(tokens.slice(until + 1))];
}

function blocks(tokens: Token[]): Block[] {
  return folded(tokens).flatMap((token): Block[] => {
    if ('kind' in token) return [token as Block];
    switch (token.type) {
      case 'space':
      case 'checkbox':
        return [];
      case 'heading':
        return [{ kind: 'text', level: token.depth, spans: spans(token.tokens) }];
      case 'code':
        return [{ kind: 'code', language: (token.lang ?? '').split(/\s/)[0], text: token.text }];
      case 'hr':
        return [{ kind: 'rule' }];
      case 'blockquote':
        return [quote(blocks(token.tokens ?? []))];
      case 'list': {
        const list = token as Tokens.List;
        return [{ kind: 'list', start: list.ordered ? Number(list.start) || 1 : null, items: list.items.map((i) => ({ ...(i.task ? { checked: !!i.checked } : {}), blocks: blocks(i.tokens) })) }];
      }
      case 'table': {
        const table = token as Tokens.Table;
        return [{ kind: 'table', head: table.header.map((c) => spans(c.tokens)), rows: table.rows.map((r) => r.map((c) => spans(c.tokens))), ...(table.align.some((a) => a) ? { sides: table.align } : {}) }];
      }
      case 'mathBlock':
        return [{ kind: 'math', text: math(token.text) }];
      // They stand at the end.
      case 'footnote':
        return [];
      case 'paragraph':
      case 'text':
        if (token.tokens?.some((t) => t.type === 'image')) return pictured(token.tokens);
        return [{ kind: 'text', spans: token.tokens ? spans(token.tokens) : [{ text: readable(token.text) }] }];
      default:
        return token.raw.trim() ? [{ kind: 'text', spans: [{ text: token.raw.trim() }] }] : [];
    }
  });
}

/** A reply as it is shown. One that is still being written reads as far as it has got. */
export function markdown(text: string): Block[] {
  if (text.length <= MOST) {
    try {
      const tokens = reader.lexer(text);
      const notes = tokens.filter((t) => t.type === 'footnote') as (Tokens.Generic & { name: string })[];
      const list: Item[] = notes.map((n) => ({ blocks: [{ kind: 'text', spans: /^\d+$/.test(n.name) ? spans(n.tokens) : [{ text: `${n.name}: ` }, ...spans(n.tokens)] }] }));
      return [...blocks(tokens), ...(list.length ? [{ kind: 'rule' as const }, { kind: 'list' as const, start: 1, items: list }] : [])];
    } catch {
      // Shown as it came.
    }
  }
  return [{ kind: 'text', spans: [{ text }] }];
}
