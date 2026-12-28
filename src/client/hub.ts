import type { Exchange, Provider } from '../logic/signIn';
import type { Account } from './types';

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
export function hubAddress(raw: string | undefined, testing = false): string | null {
  const text = raw?.trim().replace(/\/+$/, '') ?? '';
  // A service on the developer's own machine, in a test build only.
  if (testing && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(text)) return text;
  return /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i.test(text) ? text : null;
}

/** The public folder of profile pictures (`cloud/hub/src/pictures.rs` in Vivianne). The service gives only the path in it. */
const PICTURES = 'https://qlanrjfdgqeqxnznebnq.supabase.co/storage/v1/object/public/profiles/';

/** Where a person's picture is, if the path is one the service lets them have. */
export function pictureOf(user: string, which: 'avatar' | 'banner', path: unknown): string | null {
  if (typeof path !== 'string' || !path.startsWith(`${user}/${which}-`)) return null;
  return /^\d{1,16}\.(png|jpe?g|webp|gif)$/.test(path.slice(user.length + which.length + 2)) ? PICTURES + path.split('/').map(encodeURIComponent).join('/') : null;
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
      cache: 'no-store',
      redirect: 'error',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: stop.signal,
    });
    if (reply.redirected || (reply.status >= 300 && reply.status < 400)) {
      throw new HubError('The service redirected the request. Check its configured address.', 0);
    }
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

/** Trades a Clerk session for a token of the service's own, good for an hour. */
export async function sessionToken(base: string, clerk: string, get: Fetch = fetch): Promise<string> {
  const { token } = await ask<{ token?: unknown }>(get, `${base}/v1/sign-in/session`, { method: 'POST', token: clerk, timeout: 30_000 });
  if (typeof token !== 'string' || !token) throw new HubError('The service sent an unreadable reply.', 502);
  return token;
}

type Options = {
  base: string;
  token: string;
  /** Another token for the same person: one lasts an hour. `null` when only signing in again gives one. */
  renew?: () => Promise<string | null>;
  /** There is no good token any more. It is no sign-out: what is on the phone stays the person's. */
  onRefused: () => void;
  fetch?: Fetch;
};

/** The service for one sign-in. */
export function hubClient({ base, token, renew, onRefused, fetch: get = fetch }: Options) {
  let bearer: string | null = token;
  let renewing: Promise<string | null> | null = null;

  /** One new token for all the calls that were refused together. */
  function another(refused: string): Promise<string | null> {
    if (bearer !== refused) return Promise.resolve(bearer);
    renewing ??= Promise.resolve(renew?.() ?? null).then((next) => {
      if (bearer === refused) bearer = next;
      if (!next) onRefused();
      return bearer;
    }).finally(() => (renewing = null));
    return renewing;
  }

  async function call<T>(method: Method, path: string, body?: unknown, timeout?: number): Promise<T> {
    const used = bearer;
    if (!used) throw new HubError('Sign in again.', 401);
    try {
      return await ask<T>(get, base + path, { method, token: used, body, timeout });
    } catch (error) {
      if (!(error instanceof HubError) || error.status !== 401) throw error;
      const next = await another(used);
      if (!next) throw error;
      return ask<T>(get, base + path, { method, token: next, body, timeout });
    }
  }

  return {
    call,
    async account(): Promise<Account> {
      // Who it is matters; the rest may fail without making the person look signed out.
      const [me, usage] = await Promise.all([
        call<{ user: string; name: string | null; bio?: unknown; avatar?: unknown; banner?: unknown }>('GET', '/v1/me'),
        call<{ rows: { requests: number }[] }>('GET', '/v1/usage').catch(() => null),
      ]);
      return { user: me.user, name: me.name, bio: typeof me.bio === 'string' ? me.bio : '', picture: pictureOf(me.user, 'avatar', me.avatar), banner: pictureOf(me.user, 'banner', me.banner), requests: usage && usage.rows.reduce((sum, row) => sum + row.requests, 0) };
    },
    /** The token is forgotten here even when the service cannot be told. */
    async signOut(): Promise<void> {
      const used = bearer;
      bearer = null;
      if (used) await ask(get, `${base}/v1/sign-out`, { method: 'POST', token: used });
    },
  };
}
export type Hub = ReturnType<typeof hubClient>;

export const health = (base: string, get: Fetch = fetch) => ask<{ ok: boolean }>(get, `${base}/v1/health`, {}).then((r) => r.ok === true, () => false);
