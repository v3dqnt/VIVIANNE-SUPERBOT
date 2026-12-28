import type { Desk } from './desk';
import { stamp } from './words';
import type { Thread } from './world';

const MOST = 8;
const FETCHED = 6;
const SNIPPET = 160;

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, SNIPPET);

/** A conversation of a computer's as it is on the phone, or fetched from the account when it is not. */
export async function workThread(desk: Desk, id: string): Promise<Thread | undefined> {
  const here = desk.thread(id);
  if (here) return here.desktop && here;
  const listed = desk.world().listed.find((l) => l.id === id);
  const got = listed && (await desk.deps.account()?.pull(listed, undefined));
  return got?.desktop && got;
}

/**
 * Conversations of the person's computers, from all their projects, the best match first.
 * ponytail: what is not on the phone is found by its title only; searching its words needs an index in the account.
 */
export async function findWork(desk: Desk, query: string): Promise<string> {
  const wanted = [...new Set(words(query))];
  const { threads, listed } = desk.world();
  const here = new Set(threads.map((t) => t.id));
  const away = listed.filter((l) => !here.has(l.id) && wanted.some((w) => l.title.toLowerCase().includes(w))).slice(0, FETCHED);
  const fetched = await Promise.all(away.map((l) => workThread(desk, l.id).catch(() => undefined)));
  const found = [...threads, ...fetched]
    .flatMap((t) => (t?.desktop ? [{ t, home: t.desktop }] : []))
    .map(({ t, home }) => {
      const name = `${t.title} ${home.folder} ${home.name}`.toLowerCase();
      const hits = t.messages.map((m) => ({ m, n: wanted.filter((w) => m.text.toLowerCase().includes(w)).length }));
      const best = hits.reduce((a, b) => (b.n >= a.n && b.m.text ? b : a), { m: t.messages.at(-1), n: 0 });
      // A title or a project that has the word says more than a mention somewhere.
      const score = wanted.reduce((sum, w) => sum + (name.includes(w) ? 3 : hits.some((h) => h.m.text.toLowerCase().includes(w)) ? 1 : 0), 0);
      return { t, home, score, text: best.m?.text ?? '' };
    })
    .filter((f) => !wanted.length || f.score > 0)
    .sort((a, b) => b.score - a.score || b.t.at - a.t.at)
    .slice(0, MOST);
  const jobs = workHistory(desk.world()).filter((j) => wanted.every((w) => j.search.includes(w))).slice(0, MOST)
    .map(({ work, detail }) => '- Job ' + oneLine(work.title) + ' · ' + stamp(work.at) + ' · ' + oneLine(detail));
  const conversations = found
    .map(({ t, home, text }) => `- id ${t.id}: ${oneLine(t.title) || 'untitled'}. Project ${home.folder || 'none'}, on ${home.name}. ${home.over ? 'Its turn is over' : 'In the middle of a turn'}, ${stamp(t.at)}.${text ? ` "${oneLine(text)}"` : ''}`)
    .join('\n');
  return [conversations, ...jobs].filter(Boolean).join('\n');
}

export function workHistory({ threads, works }: Pick<ReturnType<Desk['world']>, 'threads' | 'works'>) {
  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  return [...works].sort((a, b) => b.at - a.at).map((work) => {
    const message = byId.get(work.thread)?.messages.find((m) => m.id === work.message);
    const detail = [work.on, work.state, work.handed, message?.doing, message?.text].filter(Boolean).join(' · ');
    const search = [work.title, work.job, detail, ...(message?.steps ?? []).map((s) => s.text)].join(' ').toLowerCase();
    return { work, detail, search };
  });
}
