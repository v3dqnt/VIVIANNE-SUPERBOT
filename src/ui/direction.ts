import { rightToLeft } from '../logic/language';

/**
 * Text that runs from right to left. Android takes each paragraph's direction from its first strong letter, has no style
 * to set it, and lines such text up at the left of a left-to-right screen. So it is aligned here, and a mark is put first
 * for a paragraph that is mostly right-to-left and begins with a Latin name.
 */
const MARK = '\u200f';
export function directed(text: string) {
  const rtl = rightToLeft(text);
  return { rtl, mark: rtl ? MARK : '', text: rtl ? { textAlign: 'right' as const, writingDirection: 'rtl' as const } : undefined, row: rtl ? ('row-reverse' as const) : ('row' as const) };
}
