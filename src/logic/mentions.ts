export type Named = { name: string };

export function mentions(text: string, team: readonly Named[]) {
  const hits: { name: string; start: number; end: number }[] = [];
  if (!text.includes('@')) return hits;
  const names = ['Prime', ...team.map((b) => b.name)].sort((a, b) => b.length - a.length);
  for (const match of text.matchAll(/(?:^|\s)@/g)) {
    const start = match.index! + match[0].length - 1;
    if (start < (hits.at(-1)?.end ?? 0)) continue;
    const tail = text.slice(start + 1, start + 67);
    const name = names.find((n) => tail.slice(0, n.length).toLowerCase() === n.toLowerCase() &&
      (!tail[n.length] || /[\s.,!?:;)]/.test(tail[n.length]!)));
    if (name) hits.push({ name, start, end: start + name.length + 1 });
  }
  return hits;
}
