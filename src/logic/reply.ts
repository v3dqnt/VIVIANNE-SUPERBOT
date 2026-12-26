/**
 * A reply in Markdown, put into another language piece by piece, so that it keeps its shape: list marks, headings, table
 * borders and code stay as they are, and only the words between are sent to the translator.
 */
const MARK = /^(\s*(?:(?:#{1,6}|[-*+]|\d{1,3}[.)]|>)\s+)*(?:\[[ xX]\]\s+)?(?:\[![A-Za-z]+\]\s*)?)(.*)$/;
const AT_ONCE = 4;

export async function inWords(text: string, put: (words: string) => Promise<string>): Promise<string> {
  const todo: string[] = [];
  const hole = (words: string) => (/\p{L}/u.test(words) && !/^\s*(?:https?:\/\/\S+|`[^`]*`)\s*$/.test(words) ? `\u0000${todo.push(words.trim()) - 1}\u0000` : words);
  let fence = '';
  const shape = text.split('\n').map((line) => {
    const mark = /^\s*(```|~~~|\$\$)/.exec(line)?.[1];
    if (mark) {
      fence = fence === mark ? '' : fence || mark;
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
