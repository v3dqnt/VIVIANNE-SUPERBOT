import type { Desktop, World } from './world';

/** What ended longer ago is not waiting for anybody. It is still under Conversations. */
const LATELY_MS = 7 * 86_400_000;

/** A turn that is over, in a conversation that waits for the person's next words. */
export type Over = { thread: string; title: string; at: number; where: string; failed: boolean; /** Not opened since it ended. */ fresh: boolean };

/**
 * Where a conversation from a computer lives, as that computer said when it sent it, or `undefined` for one that began on
 * a phone.
 */
export function desktopOf(doc: Record<string, unknown>): Desktop | undefined {
  const { provider, model, history } = doc;
  const home = (doc.home ?? {}) as Partial<Record<'worker' | 'name' | 'folder', unknown>>;
  if (typeof home.worker !== 'string' || !home.worker) return undefined;
  const words = (value: unknown, or: string) => (typeof value === 'string' && value ? value.slice(0, 80) : or);
  const last = (Array.isArray(history) ? (history as Record<string, unknown>[]) : []).filter((m) => m && !m.context).at(-1);
  const calls = Array.isArray(last?.tool_calls) ? last.tool_calls.length : 0;
  return {
    worker: home.worker,
    name: words(home.name, 'your computer'),
    folder: words(home.folder, ''),
    seat: typeof provider === 'string' ? provider : '',
    model: typeof model === 'string' ? model : '',
    // A copy can be sent in the middle of a turn: over is only what ends in words of the agent's.
    over: last?.role === 'assistant' && typeof last.text === 'string' && !!last.text.trim() && !calls,
  };
}

/** The cloud's and the computers' conversations that finished their turn, newest first, one line for each. */
export function turnsOver({ threads, works, since }: Pick<World, 'threads' | 'works' | 'since'>, now: number): Over[] {
  const over = new Map<string, Over>();
  for (const t of threads) {
    if (!t.desktop?.over || (t.closed ?? 0) >= t.rev) continue;
    over.set(t.id, { thread: t.id, title: t.title, at: t.at, where: [t.desktop.folder, t.desktop.name].filter(Boolean).join(' on '), failed: false, fresh: t.at > since && (t.opened ?? 0) < t.rev });
  }
  // The newest last, so it is the one that counts for its conversation.
  for (const w of [...works].sort((a, b) => a.at - b.at)) {
    if (w.state === 'running' || w.closed) over.delete(w.thread);
    else over.set(w.thread, { thread: w.thread, title: w.title, at: w.at, where: w.on ?? 'your computer', failed: w.state === 'failed', fresh: !w.seen });
  }
  return [...over.values()].filter((o) => now - o.at < LATELY_MS).sort((a, b) => b.at - a.at);
}
