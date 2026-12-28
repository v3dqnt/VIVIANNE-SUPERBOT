/**
 * The wake signal: the service's database says on the person's own channel (`person:<user id>`) that a job of theirs
 * changed, and the phone makes its usual call at once. The signal carries nothing, and polling goes on without it.
 * It speaks as much of Supabase Realtime (Phoenix channels, version 2) as that takes.
 */

/** What a phone is signalled about. Computers are told `work`. */
const NEWS = 'job';
const HEARTBEAT_MS = 25_000;
/** A token is replaced this long before it ends. */
const EARLY_MS = 60_000;
/** Between tries, doubling from the first. */
const RETRY_MS = 2000;
const RETRY_MOST_MS = 60_000;
/** For a service with no channel, or one that will not let this phone join. */
const ASK_AGAIN_MS = 30 * 60_000;
const MAX_FRAME = 64 * 1024;

type Call = <T>(method: 'POST', path: string) => Promise<T>;
export type Socket = {
  send(text: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};
export type Open = (url: string) => Socket;
type Token = { token?: unknown; expires_at?: unknown; url?: unknown; key?: unknown };

/** One listener for whoever there is to listen as: opened and closed as that changes. */
export function hearer<T>(start: (of: T) => () => void) {
  let now: { of: T; stop: () => void } | null = null;
  return (want: T | null) => {
    if ((now?.of ?? null) === want) return;
    now?.stop();
    now = want === null ? null : { of: want, stop: start(want) };
  };
}

/** Cuts a wait short. A signal during a request is kept, since the count has moved. */
export function bell() {
  let rung = 0;
  const waiting = new Set<() => void>();
  return {
    ring() {
      rung += 1;
      waiting.forEach((done) => done());
    },
    count: () => rung,
    /** `ms`, or less when rung since `seen`, but never under `least`: many signals become one call. */
    async wait(ms: number, seen: number, least: number): Promise<void> {
      const floor = Math.min(ms, least);
      await new Promise((done) => setTimeout(done, floor));
      if (rung !== seen) return;
      await new Promise<void>((done) => {
        const end = () => {
          clearTimeout(timer);
          waiting.delete(end);
          done();
        };
        const timer = setTimeout(end, ms - floor);
        waiting.add(end);
      });
    },
  };
}

/** The token's `sub`, which names the channel. The server checks it again: this only chooses what to ask for. */
function whose(token: string): string | null {
  try {
    const part = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const { sub } = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))) as { sub?: unknown };
    return typeof sub === 'string' && /^[\w.:|-]{1,200}$/.test(sub) ? sub : null;
  } catch {
    return null;
  }
}

/** What the service gave, when a channel can be joined with it. Its address and token are never written anywhere. */
function read(said: Token) {
  const { token, expires_at, url, key } = said;
  if (typeof token !== 'string' || typeof url !== 'string' || typeof key !== 'string' || typeof expires_at !== 'number') return null;
  const host = /^https:\/\/([a-z0-9.-]+(?::\d+)?)\/?$/i.exec(url)?.[1];
  const sub = whose(token);
  if (!host || !sub) return null;
  return {
    token,
    ends: expires_at * 1000,
    address: `wss://${host}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=2.0.0`,
    topic: `realtime:person:${sub}`,
  };
}

/** Listens until the returned function is called. */
export function listen(call: Call, ring: () => void, open: Open = (url) => new WebSocket(url) as unknown as Socket): () => void {
  let stopped = false;
  let socket: Socket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let beat: ReturnType<typeof setInterval> | undefined;
  let renew: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  function drop() {
    clearInterval(beat);
    clearTimeout(renew);
    const old = socket;
    socket = null;
    if (!old) return;
    old.onopen = old.onmessage = old.onclose = old.onerror = null;
    old.close();
  }

  function again(ms?: number) {
    drop();
    clearTimeout(retry);
    if (stopped) return;
    failures += 1;
    retry = setTimeout(() => void connect(), ms ?? Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** (failures - 1)));
  }

  const ask = async () => read(await call<Token>('POST', '/v1/realtime-token'));

  async function connect() {
    let got: Awaited<ReturnType<typeof ask>>;
    try {
      got = await ask();
    } catch (error) {
      return again((error as { status?: number })?.status === 404 ? ASK_AGAIN_MS : undefined);
    }
    if (stopped) return;
    if (!got) return again(ASK_AGAIN_MS);
    const { address, topic } = got;
    let ref = 1;
    let unanswered = false;
    const send = (join: string | null, on: string, event: string, payload: object) =>
      socket?.send(JSON.stringify([join, String(ref++), on, event, payload]));

    const made = open(address);
    socket = made;

    /** A renewal answered after its socket was dropped does nothing. */
    function keepFresh(ends: number) {
      renew = setTimeout(
        () =>
          void ask().then(
            (next) => {
              if (stopped || socket !== made) return;
              if (!next || next.topic !== topic) return again();
              send('1', topic, 'access_token', { access_token: next.token });
              keepFresh(next.ends);
            },
            () => void (!stopped && socket === made && again()),
          ),
        Math.max(EARLY_MS, ends - Date.now() - EARLY_MS),
      );
    }

    made.onopen = () => {
      send('1', topic, 'phx_join', {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: false, key: '' }, postgres_changes: [], private: true },
        access_token: got.token,
      });
      beat = setInterval(() => {
        if (unanswered) return again();
        unanswered = true;
        send(null, 'phoenix', 'heartbeat', {});
      }, HEARTBEAT_MS);
      keepFresh(got.ends);
    };
    made.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > MAX_FRAME) return;
      let frame: unknown;
      try {
        frame = JSON.parse(data);
      } catch {
        return;
      }
      if (!Array.isArray(frame) || frame.length !== 5) return;
      const [, sent, on, event, payload] = frame as [unknown, unknown, unknown, unknown, { status?: unknown; event?: unknown } | null];
      if (on === 'phoenix') unanswered = false;
      if (on !== topic) return;
      if (event === 'phx_reply' && sent === '1') {
        if (payload?.status !== 'ok') return again(ASK_AGAIN_MS);
        failures = 0;
        // Whatever was said while not joined was missed, so every join looks once.
        ring();
      } else if (event === 'phx_error' || event === 'phx_close') again();
      else if (event === 'broadcast' && payload?.event === NEWS) ring();
    };
    made.onclose = made.onerror = () => again();
  }

  void connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    drop();
  };
}
