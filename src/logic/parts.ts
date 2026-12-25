export type Span = { text: string; as?: 'strong' | 'code' };
export type Part = { code: string } | { spans: Span[] };

/** `**bold**` and `code`. Anything else, a link above all, stays the characters it is. */
function spans(text: string): Span[] {
  return text
    .replace(/^#{1,6} +(.+)$/gm, '**$1**')
    .replace(/^(\s*)[-*] +/gm, '$1• ')
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)
    .filter(Boolean)
    .map((s): Span => (s.length > 4 && s.startsWith('**') && s.endsWith('**') ? { text: s.slice(2, -2), as: 'strong' } : s.length > 2 && s.startsWith('`') && s.endsWith('`') ? { text: s.slice(1, -1), as: 'code' } : { text: s }));
}

/** A reply as it is shown: words, and blocks of code. A block still being written counts as one. */
export function parts(text: string): Part[] {
  const out: Part[] = [];
  text.split(/^ *```[^\n`]*\n?/m).forEach((piece, i) => {
    const clean = piece.replace(/^\n+|\s+$/g, '');
    if (clean) out.push(i % 2 ? { code: clean } : { spans: spans(clean) });
  });
  return out;
}
