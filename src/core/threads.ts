import { gzipSync, strToU8 } from 'fflate';

import type { Message } from '../client/types';
import { type Said, transcript, unpack } from '../logic/conversation';
import { toBase64 } from '../logic/jobs';
import { desktopOf } from './waiting';
import { type Listed, MOST_MESSAGES, type Thread } from './world';

/**
 * Conversations in the person's account, in the form Vivianne keeps them on a computer (`SavedThread` in its
 * `crates/runtime/src/store.rs`). The phone only ever adds to `history`: whatever else a computer keeps stays as it is.
 */
export type Call = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number) => Promise<T>;
type Doc = Record<string, unknown> & { history: Record<string, unknown>[] };

const TIMEOUT_MS = 45_000;
const status = (error: unknown) => (error as { status?: number })?.status;
const path = (id: string) => `/v1/threads/${encodeURIComponent(id)}`;

const fresh = (thread: Thread): Doc => ({
  id: thread.id, workspace: '', title: '', title_source: 'auto', provider: 'sarvam', model: '', mode: 'ask', updated_at: 0, history: [],
});

function open(body: string): Doc {
  const doc = JSON.parse(unpack(body)) as Doc;
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.history)) throw new Error('This is not a conversation.');
  return doc;
}

/** What a message is in the account: its words. Files stay on the phone and are only named. */
function entry(message: Message): Record<string, unknown> {
  const names = message.from === 'you' && message.files?.length ? `[Files: ${message.files.map((f) => f.name).join(', ')}]` : '';
  return { role: message.from === 'you' ? 'user' : 'assistant', text: [message.text, names].filter(Boolean).join('\n\n'), at: message.at };
}

const same = (a: Record<string, unknown>, b: Record<string, unknown>) => a.role === b.role && a.at === b.at && a.text === b.text;

/** Ready to go to the account: said to the end, and not there yet. */
export const unsent = (thread: Thread) => (thread.apart ? [] : thread.messages.filter((m) => !m.kept && m.there === undefined && !m.streaming && !(m.failed && !m.job) && (m.text || m.files?.length)));

/** Keep local messages until they are reconciled. Limit only history already in the account. */
export function trimHistory(messages: Message[]): Message[] {
  const cutoff = Math.max(0, messages.length - MOST_MESSAGES);
  return cutoff ? messages.filter((message, index) => index >= cutoff || !message.kept) : messages;
}

/** How often the person said this, in what the account has. A computer may add the names of files after it. */
export const timesSaid = (all: { from: string; text: string; there?: number }[], text: string) => {
  const said = text.trim();
  return all.filter((m) => {
    if (m.from !== 'you' || m.there !== undefined) return false;
    const words = m.text.trim();
    if (words === said) return true;
    if (said === '' || !words.startsWith(said + '\n\n')) return false;
    const suffix = words.slice(said.length + 2);
    return !suffix.includes('\n') && (suffix.startsWith('Attached: ') || (suffix.startsWith('[Files: ') && suffix.endsWith(']')));
  }).length;
};

/** Without what a computer has by now put into its conversation: the person's words, and the reply that went well. */
function arrived(left: Message[], all: Message[]): Message[] {
  const gone = new Set<Message>();
  left.forEach((m, i) => {
    if (m.there === undefined || m.from !== 'you' || timesSaid(all, m.text) <= m.there) return;
    gone.add(m);
    const reply = left[i + 1];
    if (reply?.there !== undefined && reply.from === 'bot' && !reply.streaming && !reply.failed) gone.add(reply);
  });
  return left.filter((m) => !gone.has(m));
}

/** The account's words with this phone's extras (files, steps, sound), then what the account does not have yet. */
export function merge(mine: Message[], said: Said[], at: number): Message[] {
  const left = [...mine];
  const all = said.map((s, i): Message => {
    const found = left.findIndex((m) => {
      const e = entry(m);
      return e.role === (s.from === 'you' ? 'user' : 'assistant') && e.at === s.at && String(e.text).trim() === s.text;
    });
    if (found >= 0) return { ...left.splice(found, 1)[0]!, kept: true };
    return { id: `a${s.at ?? 0}-${i}`, from: s.from === 'you' ? 'you' : 'bot', text: s.text, at: s.at ?? at, kept: true, ...(s.from === 'you' ? {} : { outside: 2 as const }) };
  });
  return trimHistory([...all, ...arrived(left.filter((m) => !m.kept), all)]);
}

export function accountThreads(call: Call) {
  const opened = new Map<string, { rev: number; doc: Doc }>();

  async function fetched(id: string): Promise<{ rev: number; doc: Doc }> {
    const { rev, body } = await call<{ rev: number; body: string }>('GET', path(id), undefined, TIMEOUT_MS);
    const now = { rev, doc: open(body) };
    // One is enough: a conversation goes on in one place at a time, and a long one is megabytes.
    opened.clear();
    opened.set(id, now);
    return now;
  }

  return {
    async list(): Promise<{ all: Listed[]; deleted: Set<string> }> {
      type Remote = { id: string; rev: number; title: string; updated_at: number; deleted: boolean };
      const { threads } = await call<{ threads: Remote[] }>('GET', '/v1/threads');
      return {
        all: threads.filter((t) => !t.deleted).map((t) => ({ id: t.id, title: t.title, at: t.updated_at, rev: t.rev })),
        deleted: new Set(threads.filter((t) => t.deleted).map((t) => t.id)),
      };
    },

    /** One conversation as it is in the account now, with what this phone has of it. */
    async pull(listed: Listed, mine: Thread | undefined): Promise<Thread> {
      const { rev, doc } = await fetched(listed.id);
      const title = typeof doc.title === 'string' && doc.title ? doc.title : listed.title;
      return { ...mine, id: listed.id, title, at: listed.at, rev, desktop: desktopOf(doc), messages: merge(mine?.messages ?? [], transcript(JSON.stringify(doc)), listed.at) };
    },

    /**
     * Adds what was said here. Another device may have written meanwhile, or an earlier try may have arrived without its
     * answer: then it reads again, and adds only what is not there.
     */
    async push(thread: Thread): Promise<{ rev: number; sent: Set<string> } | 'deleted' | 'full'> {
      const news = unsent(thread);
      for (let tries = 0; ; tries++) {
        const had = opened.get(thread.id);
        const base = thread.rev === 0 && !tries ? { rev: 0, doc: fresh(thread) } : had && !tries && had.rev === thread.rev ? had : await fetched(thread.id);
        const add = news.map(entry).filter((e) => !base.doc.history.some((h) => same(h, e)));
        const doc: Doc = { ...base.doc, title: base.doc.title || thread.title, updated_at: Math.floor(thread.at / 1000), history: [...base.doc.history, ...add] };
        try {
          const body = toBase64(gzipSync(strToU8(JSON.stringify(doc))));
          const { rev } = await call<{ rev: number }>('PUT', path(thread.id), { base_rev: base.rev, title: String(doc.title).slice(0, 200), body }, TIMEOUT_MS);
          opened.clear();
          opened.set(thread.id, { rev, doc });
          return { rev, sent: new Set(news.map((m) => m.id)) };
        } catch (error) {
          opened.delete(thread.id);
          const code = status(error);
          if (code === 410) return 'deleted';
          if (code === 413) return 'full';
          if (code !== 409 || tries >= 3) throw error;
        }
      }
    },

    remove: (id: string) => call('DELETE', path(id)),
  };
}
export type AccountThreads = ReturnType<typeof accountThreads>;
