import { type Conversation, type Said, read } from '../logic/conversation';
import type { Exchange, Provider } from '../logic/signIn';
import { botClient, type Phone } from './bot';
import { sampleClient } from './sample';
import type { Client } from './types';

const TIMEOUT_MS = 15_000;

export class HubError extends Error {
  constructor(
    message: string,
    /** 0 when the service was not reached. */
    readonly status: number,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

/** The service's address, or `null` when it is not a plain `https` one. A token is only ever sent to such an address. */
export function hubAddress(raw: string | undefined): string | null {
  const text = raw?.trim().replace(/\/+$/, '') ?? '';
  return /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i.test(text) ? text : null;
}

type Fetch = typeof fetch;
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Asked = { method?: Method; token?: string | null; body?: unknown; timeout?: number };

async function ask<T>(get: Fetch, address: string, { method = 'GET', token, body, timeout = TIMEOUT_MS }: Asked): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  try {
    const reply = await get(address, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: stop.signal,
    });
    const said = (await reply.json().catch(() => null)) as { error?: string; retry_after?: number } | null;
    if (!reply.ok) throw new HubError(said?.error ?? `The service answered ${reply.status}.`, reply.status, said?.retry_after);
    if (!said) throw new HubError('The service sent an unreadable reply.', reply.status);
    return said as T;
  } catch (error) {
    if (error instanceof HubError) throw error;
    throw new HubError('The service could not be reached.', 0);
  } finally {
    clearTimeout(timer);
  }
}

/** The two calls of signing in, which need no token. */
export function hubSignIn(base: string, get: Fetch = fetch) {
  return {
    provider: () => ask<Provider>(get, `${base}/v1/sign-in`, {}),
    async exchange(body: Exchange): Promise<string> {
      // The service asks the provider twice. Giving up early would waste a code that works only once.
      const { token } = await ask<{ token?: unknown }>(get, `${base}/v1/sign-in`, { method: 'POST', body, timeout: 45_000 });
      if (typeof token !== 'string' || !token) throw new HubError('The service sent an unreadable reply.', 502);
      return token;
    },
  };
}

type Options = {
  base: string;
  token: string | null;
  /** The service said the token is no good, or the person signed out: forget it. */
  onSignedOut: () => Promise<void>;
  /** Without it the bot's parts stay sample data. */
  phone?: Phone;
  fetch?: Fetch;
  /** What stands in for the parts the service does not have. */
  sample?: Client;
};

/** This many opened conversations stay in memory. None is written to the phone. */
const KEPT = 12;

/**
 * The hub for what it has: who is signed in, conversations synced from the computer, jobs for the superbot, usage,
 * sign-out, health. Calls stay sample data, and so does everything while nobody is signed in.
 */
export function hubClient({ base, token, onSignedOut, phone, fetch: get = fetch, sample = sampleClient() }: Options): Client {
  let bearer = token;
  const opened = new Map<string, { rev: number; said: Said[] }>();

  async function call<T>(method: Method, path: string, body?: unknown, timeout?: number): Promise<T> {
    const used = bearer;
    if (!used) throw new HubError('Sign in first.', 401);
    try {
      return await ask<T>(get, base + path, { method, token: used, body, timeout });
    } catch (error) {
      if (error instanceof HubError && error.status === 401) await forget();
      throw error;
    }
  }

  async function forget() {
    if (!bearer) return;
    bearer = null;
    opened.clear();
    await onSignedOut();
  }

  async function conversations(): Promise<Conversation[]> {
    type Listed = { id: string; rev: number; title: string; updated_at: number; deleted: boolean };
    const { threads } = await call<{ threads: Listed[] }>('GET', '/v1/threads');
    return threads.filter((t) => !t.deleted).map(({ id, rev, title, updated_at: at }) => ({ id, rev, title, at }));
  }

  const bot = token && phone ? botClient(call, phone) : null;

  return {
    ...sample,
    ...bot,
    live: new Set(!token ? [] : bot ? ['account', 'chat', 'activity', 'approvals'] : ['account']),
    async account() {
      if (!bearer) return null;
      // Who it is matters; the rest may fail without making the person look signed out.
      const [me, usage] = await Promise.all([
        call<{ user: string; name: string | null }>('GET', '/v1/me'),
        call<{ rows: { requests: number }[] }>('GET', '/v1/usage').catch(() => null),
      ]);
      return { user: me.user, name: me.name, requests: usage && usage.rows.reduce((sum, row) => sum + row.requests, 0) };
    },
    conversations,
    async conversation(id) {
      const had = opened.get(id);
      const now = (await conversations()).find((c) => c.id === id);
      if (!now) throw new HubError('This conversation is no longer synced.', 404);
      if (had && had.rev >= now.rev) return { ...now, said: had.said };
      const { rev, body } = await call<{ rev: number; body: string }>('GET', `/v1/threads/${encodeURIComponent(id)}`);
      const said = read(body);
      // Signed out while it was on its way: it is not kept.
      if (bearer) {
        opened.delete(id);
        opened.set(id, { rev, said });
      }
      if (opened.size > KEPT) opened.delete(opened.keys().next().value!);
      return { ...now, rev, said };
    },
    async signOut() {
      // Forget the token and the pairing even when the service cannot be told. Another account has other computers.
      await bot?.unpair().catch(() => {});
      try {
        if (bearer) await ask(get, `${base}/v1/sign-out`, { method: 'POST', token: bearer });
      } finally {
        await forget();
      }
    },
    health: () => ask<{ ok: boolean }>(get, `${base}/v1/health`, {}).then((r) => r.ok === true, () => false),
  };
}
