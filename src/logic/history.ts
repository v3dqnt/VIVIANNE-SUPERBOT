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

/** Why, when the person did it themselves on the Memory screen rather than said it. */
export const BY_HAND = 'Done on the Memory screen';

/** The facts that a later commit took back, so that they are not offered to be taken back again. */
export function taken(history: Commit[]): Set<string> {
  return new Set(history.filter((c) => c.kind === 'forget' && c.fact).map((c) => c.fact!));
}

/** What it did, as a word. */
export const DID: Record<Commit['kind'], string> = { remember: 'Remembered', forget: 'Forgot', answer: 'Settled' };

/** Something said in a what-if: it holds only in that conversation, until it is kept or let go. */
export type Guess = { id: string; at: number; about: string; text: string; /** Their lines when it was said, for memory to judge it by once it is kept. */ lines: string[] };
/** A what-if: a conversation where what they say is tried out, not kept. Kept, its guesses go into memory the usual way. */
export type WhatIf = { id: string; thread: string; at: number; name: string; guesses: Guess[] };

export const MOST_WHAT_IFS = 10;
export const MOST_GUESSES = 30;
const MOST_NAME = 80;
const MOST_LINES = 5;
const MOST_LINE = 300;

/** A what-if's name, one short line. */
export const nameOfWhatIf = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MOST_NAME) : '');
/** Their latest lines, cut short, kept with a guess. */
export const linesOf = (lines: string[]) => lines.map((l) => l.trim().replace(/\s+/g, ' ').slice(0, MOST_LINE)).filter(Boolean).slice(-MOST_LINES);

/** The open what-if of a conversation, if there is one. */
export const whatIfOf = (all: WhatIf[], thread: string) => all.find((w) => w.thread === thread);

/** What the model is told in a conversation with an open what-if. */
export function told(w: WhatIf): string {
  const guesses = w.guesses.length ? w.guesses.map((g) => `- ${g.id}${g.about ? ` (about ${g.about})` : ''}: ${g.text}`).join('\n') : '- nothing yet';
  return `A what-if is open in this conversation: "${w.name}". They are trying something out. What is below holds only here: it is not true yet and is not in memory, so do not treat it as known anywhere else. While it is open, remember keeps things here, not in memory. When they say to keep it, call what_if_end with keep true; when they let it go, with keep false.\n${guesses}`;
}

/** What was kept, read back safely. */
export function whatIfs(value: unknown): WhatIf[] {
  if (!Array.isArray(value)) return [];
  const str = (v: unknown) => typeof v === 'string';
  const guess = (g: unknown): Guess | null => {
    const x = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
    if (!str(x.id) || typeof x.at !== 'number' || !str(x.about) || !str(x.text) || !Array.isArray(x.lines)) return null;
    return { id: x.id as string, at: x.at, about: x.about as string, text: x.text as string, lines: linesOf(x.lines.filter(str) as string[]) };
  };
  return value
    .flatMap((w): WhatIf[] => {
      const x = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
      if (!str(x.id) || !str(x.thread) || typeof x.at !== 'number' || !nameOfWhatIf(x.name) || !Array.isArray(x.guesses)) return [];
      return [{ id: x.id as string, thread: x.thread as string, at: x.at, name: nameOfWhatIf(x.name), guesses: x.guesses.map(guess).filter((g) => g !== null).slice(-MOST_GUESSES) }];
    })
    .slice(-MOST_WHAT_IFS);
}
