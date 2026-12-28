import type { Disk } from './disk';
import type { Call } from './threads';

/** What the bots know of the person's life, and what the coding agents know of their projects. Both are in the account. */
export type Part = 'life' | 'code';
export type Heard = { lines: string[]; answered: string[] };
export type Deed =
  | { do: 'remember' | 'answer'; args: Record<string, unknown>; heard: Heard }
  | { do: 'recall' | 'forget'; args: Record<string, unknown> }
  | { do: 'beside'; request: string; history: string; thread: string; begins: boolean }
  | { do: 'note'; thread: string; asked: string; result: string }
  | { do: 'learn'; facts: unknown[]; lines: string[] };
export type Reply = { text?: string; failed?: boolean; asks?: string; standing?: string; recalled?: string; /** It could not be asked. */ unreached?: boolean; /** The fact it filed or changed, when the service names it. */ id?: string };
/** The service keeps what the clock on the wall showed, so that a day is the person's day. */
const utc = (wall: number) => wall + new Date(wall).getTimezoneOffset() * 60_000;

/** `same`: the other places the same words are kept, one for each person they are about. */
export type Fact = { id: string; same?: string[]; about: string; text: string; source: string; private: boolean; began: number | null; ended: number | null };
export type Known = { facts: Fact[]; count: number };

/** A list of things to do. It keeps its id and its words until the service has done it, so it is done once. */
type List = { id: string; part: Part; said_at: number; offset: number; deeds: Deed[] };

const FILE = 'memory-queue.json';
const MOST = 1000;
/** A turn does not wait longer for memory than this; what it wrote goes on waiting for the service. */
const PATIENCE_MS = 8000;
const BESIDE_MS = 3500;
const status = (error: unknown) => (error as { status?: number })?.status;

type Options = { /** Whose memory. What another person left waiting is not sent. */ owner: string; call: Call; disk: Disk; uuid: () => string; now?: () => number };

export async function memoryClient({ owner, call, disk, uuid, now = Date.now }: Options) {
  let queue: List[] = [];
  try {
    const saved = JSON.parse((await disk.read(FILE)) ?? 'null') as { owner?: unknown; lists?: unknown } | null;
    if (saved?.owner === owner && Array.isArray(saved.lists)) queue = saved.lists.filter((l: List | null) => l && typeof l.id === 'string' && Array.isArray(l.deeds));
  } catch {
    // Damaged: what it held is lost, the memory itself is not.
  }
  const told = new Map<string, (replies: (Reply | null)[] | null) => void>();
  let running: Promise<void> | null = null;
  let writing: Promise<void> = Promise.resolve();
  let trouble: 'full' | 'missing' | null = null;

  let closed = false;
  const save = () => (writing = writing.catch(() => {}).then(() => (closed ? undefined : disk.write(FILE, JSON.stringify({ owner, lists: queue })))));
  const list = (part: Part, deeds: Deed[], at = now()): List => ({ id: uuid(), part, said_at: at, offset: -new Date(at).getTimezoneOffset(), deeds });
  const send = async ({ part, ...body }: List, timeout?: number) => {
    const { replies } = await call<{ replies?: (Reply | null)[] }>('POST', `/v1/memory/${part}`, body, timeout);
    return Array.isArray(replies) ? replies : [];
  };

  async function run() {
    while (queue.length && !closed) {
      const next = queue[0]!;
      let replies: (Reply | null)[] | null = null;
      try {
        replies = await send(next, 30_000);
        trouble = null;
      } catch (error) {
        const code = status(error);
        trouble = code === 413 ? 'full' : code === 404 ? 'missing' : trouble;
        // Only a list the service will never take is given up; anything else waits for the next time.
        if (code !== 400 && code !== 413) return;
      }
      queue = queue.filter((l) => l !== next);
      await save();
      told.get(next.id)?.(replies);
      told.delete(next.id);
    }
  }

  const flush = () => (running ??= run().finally(() => (running = null)));

  /** Reads change nothing, so each goes on its own and is not kept for later. */
  async function read(part: Part, deed: Deed, timeout: number): Promise<Reply | null> {
    return (await send(list(part, [deed]), timeout))[0] ?? null;
  }

  return {
    flush,
    waiting: () => queue.length,
    trouble: () => trouble,

    /** Kept on the phone first, then sent. `null`: it is waiting for a connection. */
    async write(part: Part, deeds: Deed[], /** When it was said, if not now. */ at?: number): Promise<(Reply | null)[] | null> {
      if (closed) return null;
      if (queue.length >= MOST) {
        return deeds.map(() => ({ failed: true, text: 'The phone’s memory queue is full. Connect to sync it before adding more.' }));
      }
      const made = list(part, deeds, at);
      queue = [...queue, made];
      await save();
      const answer = new Promise<(Reply | null)[] | null>((done) => told.set(made.id, done));
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), PATIENCE_MS)));
      // Its own flush may have started before this was in the queue.
      const tried = flush().then(() => (told.has(made.id) ? flush() : undefined)).then(() => (told.has(made.id) ? null : answer));
      const replies = await Promise.race([answer, tried, late]);
      clearTimeout(timer);
      told.delete(made.id);
      return replies;
    },

    /** From both memories, what is known on this. */
    async recall(args: Record<string, unknown>): Promise<Reply> {
      await flush();
      const [life, code] = await Promise.all([read('life', { do: 'recall', args }, PATIENCE_MS), read('code', { do: 'recall', args }, PATIENCE_MS).catch(() => null)]);
      const projects = code?.text && !code.failed && !/^nothing/i.test(code.text) ? `\n\nFrom their projects:\n${code.text}` : '';
      return { ...life, text: `${life?.text ?? 'Nothing found.'}${projects}` };
    },

    /** What goes beside a request. Answering without it is better than waiting for it. */
    beside: (deed: Omit<Extract<Deed, { do: 'beside' }>, 'do'>) => read('life', { do: 'beside', ...deed }, BESIDE_MS).catch((): Reply => ({ unreached: true })),

    async known(part: Part): Promise<Known> {
      const { facts, fact_count: count } = await call<{ facts: Fact[]; fact_count: number }>('GET', `/v1/memory/${part}`);
      const once = new Map<string, Fact>();
      for (const f of facts) {
        const key = `${f.text.trim().toLowerCase()} ${f.ended ?? ''}`;
        const had = once.get(key);
        if (had) (had.same ??= []).push(f.id);
        else once.set(key, { ...f, began: f.began && utc(f.began) });
      }
      return { facts: [...once.values()], count: count - (facts.length - once.size) };
    },
    /** The person signed out: nothing is kept or sent any more. */
    async close() {
      closed = true;
      await writing.catch(() => {});
      await disk.remove(FILE);
    },
    async erase(part: Part) {
      queue = queue.filter((l) => l.part !== part);
      await save();
      await call('DELETE', `/v1/memory/${part}`);
    },
  };
}
export type MemoryClient = Awaited<ReturnType<typeof memoryClient>>;
