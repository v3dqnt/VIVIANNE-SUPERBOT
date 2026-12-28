/**
 * Watching a bot work while it works: what it does, line by line, and the latest picture of its screen.
 *
 * Any run can be shown by a `LiveSource`. `fromWorks` shows the work already given to a computer or the cloud, read from
 * the world, which is all there is today. A Vercel Sandbox job plugs in by being one more source: its `runs()` are the
 * jobs that are on, `subscribe` follows the job's stream and turns each event into a line (a step, its output or an
 * error) and its screenshots into `screen`, and `pause`, `resume` and `stop` call the job's own controls. Leave out what
 * the job cannot do: the screen shows a button only for what the source has. Nothing here starts work, and no control
 * here sends, pays or acts on an app: those still wait for a yes on a card.
 */
import type { Message } from '../client/types';
import type { Work, World } from './world';

export type LiveLine = { at: number; text: string; kind?: 'step' | 'output' | 'error' };
export type LiveRun = {
  id: string;
  title: string;
  state: 'running' | 'paused' | 'done' | 'failed';
  lines: LiveLine[];
  /** The latest picture of its screen: an https address or a data URL. */
  screen?: string;
  /** Where it runs, by name. */
  on?: string;
  /** The conversation it shows in, if any. */
  thread?: string;
  /** When it began, and when it was first seen to have ended. */
  started?: number;
  ended?: number;
};

export interface LiveSource {
  /** What is going on now. */
  runs(): LiveRun[];
  /** What ended lately, newest first, to look back at. */
  ended?(): LiveRun[];
  /** Hears one run as it changes, at once with how it is now. Gives the way to stop hearing it. */
  subscribe(id: string, on: (run: LiveRun) => void): () => void;
  pause?(id: string): Promise<void>;
  resume?(id: string): Promise<void>;
  stop?(id: string): Promise<void>;
}

/** Only a picture the phone may show without loading anything it was not meant to. */
export const showable = (screen?: string) => !!screen && (/^https:\/\/[^\s]+$/i.test(screen) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(screen));

/** How many ended runs are shown to look back at. */
const MOST_ENDED = 10;

const same = (a: LiveRun | null, b: LiveRun | null) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The work given to computers and the cloud, as runs, read from the world and never changed by it. `stop` is what stops
 * the reply behind a work, by its message; without it there is no Stop.
 */
export function fromWorks(read: { world(): World; subscribe(run: () => void): () => void }, more: { now?: () => number; stop?: (message: string) => Promise<void> } = {}): LiveSource {
  const now = more.now ?? Date.now;
  /** When each line was first seen, since a message keeps no time for its steps. */
  const seen = new Map<string, Map<string, number>>();

  function runOf(work: Work): LiveRun {
    const message: Message | undefined = read.world().threads.find((t) => t.id === work.thread)?.messages.find((m) => m.id === work.message);
    const times = seen.get(work.id) ?? new Map<string, number>();
    seen.set(work.id, times);
    const at = (key: string) => {
      if (!times.has(key)) times.set(key, now());
      return times.get(key)!;
    };
    const lines: LiveLine[] = (message?.steps ?? []).map((s, i) => ({ at: at(`step ${i} ${s.text}`), text: s.text, kind: s.failed ? 'error' : 'step' }));
    if (message?.text) lines.push({ at: at('output'), text: message.text, kind: message.failed ? 'error' : 'output' });
    if (message?.doing && work.state === 'running') lines.push({ at: at(`doing ${message.doing}`), text: message.doing, kind: 'step' });
    const ended = work.state === 'running' ? undefined : at('ended');
    return { id: work.id, title: work.title, state: work.state, lines, thread: work.thread, started: work.at, ...(ended ? { ended } : {}), ...(work.on ? { on: work.on } : {}) };
  }

  const find = (id: string) => {
    const work = read.world().works.find((w) => w.id === id);
    return work ? runOf(work) : null;
  };

  const { stop } = more;
  return {
    runs: () => read.world().works.filter((w) => w.state === 'running').map(runOf),
    ended: () => read.world().works.filter((w) => w.state !== 'running').sort((a, b) => b.at - a.at).slice(0, MOST_ENDED).map(runOf),
    subscribe(id, on) {
      let last = find(id);
      if (last) on(last);
      return read.subscribe(() => {
        const next = find(id);
        if (!next || same(last, next)) return;
        last = next;
        on(next);
      });
    },
    ...(stop
      ? {
          async stop(id: string) {
            const work = read.world().works.find((w) => w.id === id && w.state === 'running');
            if (work) await stop(work.message);
          },
        }
      : {}),
  };
}

/** How long, in words: "under a minute", "6 min", "1 h 5 min". */
export function spokenLength(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return 'under a minute';
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

/** How long a run took, or has taken so far. Empty when it is not known when it began. */
export function took(run: LiveRun, now: number): string {
  if (run.started === undefined) return '';
  const going = run.state === 'running' || run.state === 'paused';
  if (going) return `${spokenLength(now - run.started)} so far`;
  return run.ended ? `took ${spokenLength(run.ended - run.started)}` : '';
}

/** Whether the screen is near enough its end to follow what comes, as a log does. */
export const atEnd = ({ offset, content, view }: { offset: number; content: number; view: number }, slack = 80) => content - offset - view <= slack;

/** A source held in memory, for tests and for trying the screen: runs are added and changed by hand. */
export function memorySource(first: LiveRun[] = [], controls = true) {
  let all = first;
  const listeners = new Set<() => void>();
  const change = (id: string, make: (run: LiveRun) => LiveRun) => {
    all = all.map((r) => (r.id === id ? make(r) : r));
    listeners.forEach((run) => run());
  };
  const state = (to: LiveRun['state']) => async (id: string) => change(id, (r) => (r.state === 'done' || r.state === 'failed' ? r : { ...r, state: to }));
  const source: LiveSource = {
    runs: () => all.filter((r) => r.state === 'running' || r.state === 'paused'),
    subscribe(id, on) {
      const tell = () => {
        const run = all.find((r) => r.id === id);
        if (run) on(run);
      };
      tell();
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    ...(controls ? { pause: state('paused'), resume: state('running'), stop: state('failed') } : {}),
  };
  return {
    source,
    add: (run: LiveRun) => {
      all = [...all, run];
      listeners.forEach((r) => r());
    },
    line: (id: string, line: LiveLine) => change(id, (r) => ({ ...r, lines: [...r.lines, line] })),
    set: (id: string, part: Partial<LiveRun>) => change(id, (r) => ({ ...r, ...part })),
  };
}
