/** An SVG that draws only from itself. `null`: it names something outside, or runs something, so it is shown as text. */
export function ownDrawing(svg: string): string | null {
  if (/<\s*(?:[\w-]+:)?(?:script|foreignObject|feImage)\b|@import|<!ENTITY/i.test(svg)) return null;
  for (const [, , at] of svg.matchAll(/\bhref\s*=\s*(["'])([\s\S]*?)\1/gi)) if (!/^\s*(#|data:image\/(png|jpe?g|gif|webp);)/i.test(at!)) return null;
  if (/url\((?!\s*["']?\s*#)/i.test(svg)) return null;
  const from = svg.search(/<svg\b/i);
  return from < 0 ? null : svg.slice(from);
}
