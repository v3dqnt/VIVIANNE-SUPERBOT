/**
 * A reply in Markdown, put into another language piece by piece, so that it keeps its shape: list marks, headings, table
 * borders and code stay as they are, and only the words between are sent to the translator.
 */
const MARK = /^(\s*(?:(?:#{1,6}|[-*+]|\d{1,3}[.)]|>)\s+)*(?:\[[ xX]\]\s+)?(?:\[![A-Za-z]+\]\s*)?)(.*)$/;
/** What must arrive as it was written: inline code, addresses, and the brackets of a link around the words of it. */
const KEPT = /(`+[^`]*`+|\]\([^()\s]*(?:\([^()\s]*\))?(?:\s+"[^"]*")?\)|<?https?:\/\/[^\s<>()\]]+>?|!?\[)/;
const AT_ONCE = 4;

export async function inWords(text: string, put: (words: string) => Promise<string>): Promise<string> {
  const todo: string[] = [];
  const mark = (words: string) => (/\p{L}/u.test(words) ? words.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, before: string, said: string, after: string) => `${before}\u0000${todo.push(said) - 1}\u0000${after}`) : words);
  // Split on a pattern that captures, the kept parts are every second one.
  const hole = (words: string) => words.split(KEPT).map((part, i) => (i % 2 ? part : mark(part))).join('');
  let fence = '';
  const shape = text.split('\n').map((line) => {
    const opens = /^\s*(```|~~~|\$\$)/.exec(line)?.[1];
    if (opens) {
      fence = fence === opens ? '' : fence || opens;
      return line;
    }
    if (fence) return line;
    if (/^\s*\|.*\|\s*$/.test(line)) return line.split('|').map((cell) => (/\p{L}/u.test(cell) ? ` ${hole(cell.trim())} ` : cell)).join('|');
    const [, lead = '', words = ''] = MARK.exec(line) ?? [];
    return lead + hole(words);
  });
  const done: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let i = next++; i < todo.length; i = next++) done[i] = await put(todo[i]!);
  }));
  // The marks left for the words are a character no reply has.
  return shape.join('\n').replace(/\u0000(\d+)\u0000/g, (_, i: string) => done[Number(i)] ?? '');
}
