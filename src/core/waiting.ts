import type { Desktop, World } from './world';

/** What ended longer ago is not waiting for anybody. It is still under Conversations. */
const LATELY_MS = 7 * 86_400_000;

/** A turn that is over, in a conversation that waits for the person's next words. */
export type Over = { thread: string; title: string; at: number; where: string; failed: boolean; /** Not opened since it ended. */ fresh: boolean };

/** The last folder of a path, from any system. */
export const folderName = (path: string) => path.split(/[\\/]+/).filter(Boolean).at(-1) ?? '';

/**
 * Where a conversation from a computer lives, read from the account's copy, or `undefined` for one that began on a phone.
 * What the phone itself gave a computer is saved there under `superbot/jobs`, and is known here as work already.
 */
export function desktopOf(doc: Record<string, unknown>): Desktop | undefined {
  const { workspace, provider, model, history } = doc;
  if (typeof workspace !== 'string' || !workspace || /[\\/]superbot[\\/]jobs[\\/]/.test(workspace)) return undefined;
  const last = (Array.isArray(history) ? (history as Record<string, unknown>[]) : []).filter((m) => m && !m.context).at(-1);
  const calls = Array.isArray(last?.tool_calls) ? last.tool_calls.length : 0;
  return {
    folder: folderName(workspace),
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
    over.set(t.id, { thread: t.id, title: t.title, at: t.at, where: t.desktop.folder, failed: false, fresh: t.at > since && (t.opened ?? 0) < t.rev });
  }
  // The newest last, so it is the one that counts for its conversation.
  for (const w of [...works].sort((a, b) => a.at - b.at)) {
    if (w.state === 'running' || w.closed) over.delete(w.thread);
    else over.set(w.thread, { thread: w.thread, title: w.title, at: w.at, where: w.on ?? 'your computer', failed: w.state === 'failed', fresh: !w.seen });
  }
  return [...over.values()].filter((o) => now - o.at < LATELY_MS).sort((a, b) => b.at - a.at);
}
