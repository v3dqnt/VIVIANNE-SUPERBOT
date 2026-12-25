import { lexer, type Token, type Tokens } from 'marked';

/** `link` is the whole address, always `https` or `http`. */
export type Span = { text: string; strong?: true; em?: true; strike?: true; code?: true; link?: string };
export type Item = { checked?: boolean; blocks: Block[] };
export type Block =
  | { kind: 'text'; level?: number; spans: Span[] }
  | { kind: 'code'; language: string; text: string }
  | { kind: 'list'; start: number | null; items: Item[] }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'table'; head: Span[][]; rows: Span[][][] }
  | { kind: 'rule' };

/** Longer than any reply is meant to be. It is shown as it came. */
const MOST = 100_000;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const readable = (text: string) => text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => NAMED[name]!);

function address(href: string): string | undefined {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function spans(tokens: Token[] | undefined, how: Omit<Span, 'text'> = {}): Span[] {
  return (tokens ?? []).flatMap((token): Span[] => {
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
      case 'checkbox':
        return [];
      case 'text':
      case 'escape':
        return 'tokens' in token && token.tokens?.length ? spans(token.tokens, how) : [{ ...how, text: readable(token.text) }];
      // HTML above all: the characters it is.
      default:
        return token.raw ? [{ ...how, text: token.raw }] : [];
    }
  });
}

function blocks(tokens: Token[]): Block[] {
  return tokens.flatMap((token): Block[] => {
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
        return [{ kind: 'quote', blocks: blocks(token.tokens ?? []) }];
      case 'list': {
        const list = token as Tokens.List;
        return [{ kind: 'list', start: list.ordered ? Number(list.start) || 1 : null, items: list.items.map((i) => ({ ...(i.task ? { checked: !!i.checked } : {}), blocks: blocks(i.tokens) })) }];
      }
      case 'table': {
        const table = token as Tokens.Table;
        return [{ kind: 'table', head: table.header.map((c) => spans(c.tokens)), rows: table.rows.map((r) => r.map((c) => spans(c.tokens))) }];
      }
      case 'paragraph':
      case 'text':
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
      return blocks(lexer(text, { gfm: true }));
    } catch {
      // Shown as it came.
    }
  }
  return [{ kind: 'text', spans: [{ text }] }];
}
