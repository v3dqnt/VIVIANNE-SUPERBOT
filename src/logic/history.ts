/** Every change to memory made from this phone, as a commit: what changed, and the line of theirs that made it. */
export type Commit = {
  id: string;
  at: number;
  kind: 'remember' | 'forget' | 'answer';
  /** Who or what it is about. */
  about: string;
  text: string;
  /** The fact in memory, when the service named it. */
  fact?: string;
  /** What the person said that made it: their own words. */
  why: string;
  thread: string;
};

/** How many are kept on the phone. The oldest go first. */
export const MOST_COMMITS = 500;
/** How many one answer gives. */
export const MOST_BLAMED = 20;
const KINDS = ['remember', 'forget', 'answer'];
const MOST_WHY = 300;

export const commit = (history: Commit[], made: Commit): Commit[] => [...history, made].slice(-MOST_COMMITS);

/** The person's latest line, cut short: that is why it changed. */
export const whyOf = (lines: string[]) => (lines.findLast((l) => l.trim()) ?? '').trim().replace(/\s+/g, ' ').slice(0, MOST_WHY);

/** The commits that touched it, newest first: by a commit's or a fact's id, or by words of who it is about and what it says. */
export function blame(history: Commit[], { about = '', id = '' }: { about?: string; id?: string }): Commit[] {
  const words = about.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (c: Commit) =>
    (!id || c.id === id || c.fact === id) && words.every((w) => `${c.about} ${c.text}`.toLowerCase().includes(w));
  return history.filter(hit).reverse().slice(0, MOST_BLAMED);
}

/** What was kept, read back safely: a commit that is missing a part is left out. */
export function commits(value: unknown): Commit[] {
  if (!Array.isArray(value)) return [];
  const ok = (c: Record<string, unknown>) =>
    typeof c.id === 'string' && typeof c.at === 'number' && KINDS.includes(c.kind as string) && typeof c.about === 'string' && typeof c.text === 'string' && typeof c.why === 'string' && typeof c.thread === 'string';
  return value
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && ok(c as Record<string, unknown>))
    .map((c) => ({ id: c.id, at: c.at, kind: c.kind, about: c.about, text: c.text, why: c.why, thread: c.thread, ...(typeof c.fact === 'string' ? { fact: c.fact } : {}) }) as Commit)
    .slice(-MOST_COMMITS);
}

/** What it did, as a word. */
export const DID: Record<Commit['kind'], string> = { remember: 'Remembered', forget: 'Forgot', answer: 'Settled' };
