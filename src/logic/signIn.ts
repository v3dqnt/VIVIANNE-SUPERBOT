/**
 * Signing in through the phone's browser (OAuth code with PKCE, RFC 7636 and 8252). The app never sees a password or
 * the provider's tokens: it brings back a code, and the service trades that for its own token.
 */

/** Where the browser comes back to. The service and the provider each accept exactly this, so it is written once. */
export const REDIRECT = 'vivianne://callback';
/** On Android the browser can be reported closed a moment before the answer it closed with arrives. */
const GRACE_MS = 1500;
const LONGEST_MS = 10 * 60_000;

export type Provider = { authorize_endpoint: string; client_id: string; scope: string };
export type Exchange = { code: string; code_verifier: string; redirect_uri: string };
export type Callback = { code?: string; state?: string; error?: string };

export type SignInState = { at: 'ready' | 'opening' | 'browser' | 'finishing' | 'done' } | { at: 'problem'; text: string };

export type Deps = {
  provider(): Promise<Provider>;
  /** Trades the code for the service's token. */
  exchange(body: Exchange): Promise<string>;
  /** Opens the page. The address it came back with, or `null` when the browser was closed. */
  open(url: string): Promise<string | null>;
  random(bytes: number): Uint8Array;
  /** SHA-256 of the text, in base64. */
  sha256(text: string): Promise<string>;
  /** Keeps the token, then uses it. */
  signedIn(token: string): Promise<void>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

const urlSafe = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const secret = (bytes: Uint8Array) => urlSafe(btoa(String.fromCharCode(...bytes)));
export const challenge = async (verifier: string, sha256: Deps['sha256']) => urlSafe(await sha256(verifier));

/** What came back, from its address. Anything that is not our callback is `null`. */
export function readCallback(url: string): Callback | null {
  if (!url.startsWith(`${REDIRECT}?`)) return null;
  const found: Record<string, string> = {};
  for (const pair of url.slice(REDIRECT.length + 1).split('#')[0]!.split('&')) {
    const [key = '', ...value] = pair.split('=');
    if (!['code', 'state', 'error'].includes(key) || key in found) continue;
    try {
      found[key] = decodeURIComponent(value.join('=').replace(/\+/g, ' '));
    } catch {
      return null;
    }
  }
  return found;
}

/** Why it failed, in words for the person. */
export function explain(error: unknown): string {
  const { status, retryAfter } = (error ?? {}) as { status?: number; retryAfter?: number };
  if (status === 0) return 'The service could not be reached. Check your connection and try again.';
  if (status === 400) return 'This service does not accept sign-ins from a phone yet.';
  if (status === 401) return 'The service did not accept that sign-in. Try again.';
  if (status === 404) return 'This service has no sign-in set up.';
  if (status === 429) return `Too many tries. Wait ${retryAfter ? `${retryAfter} s` : 'a minute'}, then try again.`;
  if (status && status >= 500) return 'The service has a problem right now. Try again in a minute.';
  return 'The sign-in did not finish. Try again.';
}

export function signInFlow(deps: Deps) {
  const now = deps.now ?? Date.now;
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const listeners = new Set<() => void>();
  let state: SignInState = { at: 'ready' };
  let pending: { state: string; verifier: string; since: number } | null = null;

  const set = (to: SignInState) => {
    state = to;
    for (const run of listeners) run();
  };
  const problem = (text: string) => set({ at: 'problem', text });

  /**
   * Takes what the browser brought back. Android can deliver it twice, by the browser session and as a link that opens
   * the app, so an attempt is used up by the first one and the second changes nothing.
   */
  async function deliver(back: Callback): Promise<void> {
    if (!pending || now() - pending.since > LONGEST_MS) {
      pending = null;
      // The app was closed while the browser was open, so what the answer belongs to is gone.
      if (state.at === 'ready' || state.at === 'browser') problem('That sign-in was interrupted. Try again.');
      return;
    }
    // Without our state it may be any page or app opening the link.
    if (back.state !== pending.state) return;
    const { verifier } = pending;
    pending = null;
    if (!back.code) {
      return problem(back.error === 'access_denied' ? 'You cancelled the sign-in.' : 'The sign-in page reported a problem. Try again.');
    }
    set({ at: 'finishing' });
    try {
      await deps.signedIn(await deps.exchange({ code: back.code, code_verifier: verifier, redirect_uri: REDIRECT }));
      set({ at: 'done' });
    } catch (error) {
      problem(explain(error));
    }
  }

  return {
    state: () => state,
    subscribe(run: () => void) {
      listeners.add(run);
      return () => void listeners.delete(run);
    },
    deliver,
    reset() {
      if (state.at === 'problem' || state.at === 'done') set({ at: 'ready' });
    },
    async start(): Promise<void> {
      if (state.at === 'opening' || state.at === 'browser' || state.at === 'finishing') return;
      set({ at: 'opening' });
      try {
        const { authorize_endpoint: page, client_id, scope } = await deps.provider();
        if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/[^?#\s]*$/i.test(page)) throw new Error('not a sign-in page');
        const mine = { state: secret(deps.random(32)), verifier: secret(deps.random(32)), since: now() };
        const query = {
          response_type: 'code',
          client_id,
          redirect_uri: REDIRECT,
          scope,
          state: mine.state,
          code_challenge: await challenge(mine.verifier, deps.sha256),
          code_challenge_method: 'S256',
        };
        pending = mine;
        set({ at: 'browser' });
        const back = await deps.open(`${page}?${Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`);
        const read = back ? readCallback(back) : null;
        if (read) await deliver(read);
        else await wait(GRACE_MS);
        // Still waiting: closed without an answer. The attempt stays good, in case the answer is only late.
        if (pending === mine && (state as SignInState).at === 'browser') problem('The sign-in was not finished.');
      } catch (error) {
        pending = null;
        problem(explain(error));
      }
    },
  };
}

export type SignInFlow = ReturnType<typeof signInFlow>;
