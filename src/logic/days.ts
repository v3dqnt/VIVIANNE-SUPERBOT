import type { World } from '../core/world';

export type Did = { id: string; at: number; title: string; detail: string; failed: boolean; thread?: string };
export type Day = { start: number; did: Did[] };

const startOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The last seven days, oldest first, each with what was talked about and what was done, newest first. */
export function week({ threads, log }: Pick<World, 'threads' | 'log'>, now: number): Day[] {
  // By the calendar, not by 24 hours: some days are 23 or 25 hours long.
  const days = Array.from({ length: 7 }, (_, i): Day => {
    const date = new Date(startOf(now));
    date.setDate(date.getDate() - 6 + i);
    return { start: date.getTime(), did: [] };
  });
  const of = new Map(days.map((d) => [d.start, d]));
  const first = days[0]!.start;
  const end = new Date(days[days.length - 1]!.start).setHours(24, 0, 0, 0);
  for (const e of log) of.get(startOf(e.at))?.did.push({ id: e.id, at: e.at, title: e.title, detail: e.detail, failed: e.state === 'failed', thread: e.thread });
  for (const t of threads) {
    const talks = new Map<number, { said: number; at: number; steps: string[] }>();
    for (const m of t.messages) {
      if (m.at < first || m.at >= end) continue;
      const start = startOf(m.at);
      const talk = talks.get(start) ?? { said: 0, at: 0, steps: [] };
      talks.set(start, talk);
      if (m.from === 'you') talk.said += 1;
      talk.at = Math.max(talk.at, m.at);
      // What a computer did on its way is in its own line of the log.
      if (!m.job) talk.steps.push(...(m.steps ?? []).filter((s) => !s.failed).map((s) => s.text));
    }
    for (const [start, { said, at, steps }] of talks) {
      if (!said) continue;
      const all = [...new Set(steps)];
      const more = all.length > 3 ? `, and ${all.length - 3} more` : '';
      of.get(start)?.did.push({ id: `${t.id}-${start}`, at, title: t.title || 'A conversation', detail: [plural(said, 'message'), all.slice(0, 3).join(', ') + more].filter(Boolean).join('. '), failed: false, thread: t.id });
    }
  }
  for (const d of days) d.did.sort((a, b) => b.at - a.at);
  return days;
}
