import type { Approval } from '../client/types';
import type { Over } from '../core/waiting';
import type { Question, World } from '../core/world';
import { plain, toolTitle } from './approvals';

type Ask = Approval | Question;

export function needs(
  { current, management: change, promptDrafts: drafts, keptBots: team, retiredThreads: retired }:
    Pick<World, 'current' | 'management' | 'promptDrafts' | 'keptBots' | 'retiredThreads'>,
  here: Ask[], elsewhere: { ask: Ask; thread: string }[], finished: Over[],
) {
  const pending: { key: string; thread: string | null; text: string; question: boolean }[] = [];
  if (change) {
    const verbs: Record<string, string> = { create: 'Hire', retire: 'Delete', rename: 'Rename', grant: 'Allow app access for', revoke: 'Revoke app access for' };
    pending.push({ key: 'management', thread: change.thread, text: (verbs[change.action] ?? 'Review') + ' ' + plain(change.name), question: false });
  }
  for (const d of drafts ?? []) {
    const name = d.target === 'prime' ? 'Prime' : team.find((b) => b.id === d.target)?.name;
    if (name) pending.push({ key: 'prompt-' + d.thread, thread: d.thread, text: 'Review instructions for ' + name, question: false });
  }
  for (const { ask, thread } of [...here.map((ask) => ({ ask, thread: 'thread' in ask ? ask.thread : current })), ...elsewhere]) {
    const text = ask.kind === 'job' ? plain(ask.ask.title) : ask.kind === 'call' ? toolTitle(ask.tool).what : plain(ask.text);
    pending.push({ key: ask.kind + '-' + ask.id, thread, text, question: ask.kind === 'asked' || ask.kind === 'curious' || ask.kind === 'place' });
  }
  const seen = new Set<string>();
  const active = pending.filter((p) => {
    if ((p.thread && retired?.includes(p.thread)) || seen.has(p.key)) return false;
    seen.add(p.key);
    return true;
  });
  const over = finished.filter((o) => !active.some((p) => p.thread === o.thread) && !retired?.includes(o.thread));
  return { active, over, count: active.length + over.filter((o) => o.fresh).length };
}
