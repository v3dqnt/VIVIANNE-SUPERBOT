import { bell, hearer, listen, type Socket } from './wake';

const jwt = (sub: string) => `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`;
const granted = () => ({ token: jwt('user_2x'), expires_at: Date.now() / 1000 + 900, url: 'https://abc.supabase.co', key: 'k' });

function fake() {
  const sockets: (Socket & { sent: unknown[][]; closed: boolean; url: string })[] = [];
  const open = (url: string) => {
    const socket = {
      url,
      sent: [] as unknown[][],
      closed: false,
      send: (text: string) => void socket.sent.push(JSON.parse(text)),
      close: () => void (socket.closed = true),
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
    } as (typeof sockets)[number];
    sockets.push(socket);
    return socket;
  };
  const say = (frame: unknown[]) => sockets.at(-1)!.onmessage?.({ data: JSON.stringify(frame) });
  return { sockets, open, say };
}

const topic = 'realtime:person:user_2x';
const reply = (status: string) => ['1', '1', topic, 'phx_reply', { status }];
const news = (event: string) => [null, null, topic, 'broadcast', { event, payload: {} }];
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('joins the person\'s own channel and rings once on joining and once for each job signal', async () => {
  const { sockets, open, say } = fake();
  const ring = jest.fn();
  const stop = listen((async () => granted()) as never, ring, open);
  await settle();
  expect(sockets[0]!.url).toBe('wss://abc.supabase.co/realtime/v1/websocket?apikey=k&vsn=2.0.0');
  sockets[0]!.onopen!();
  expect(sockets[0]!.sent[0]!.slice(2, 4)).toEqual([topic, 'phx_join']);
  say(reply('ok'));
  say(news('job'));
  say(news('work'));
  say([null, null, 'realtime:person:someone', 'broadcast', { event: 'job' }]);
  expect(ring).toHaveBeenCalledTimes(2);
  stop();
  expect(sockets[0]!.closed).toBe(true);
});

it('opens no socket after being stopped, and none for an address that is not https', async () => {
  const { sockets, open } = fake();
  listen((async () => granted()) as never, () => {}, open)();
  listen((async () => ({ ...granted(), url: 'http://abc.supabase.co' })) as never, () => {}, open);
  await settle();
  expect(sockets).toHaveLength(0);
});

it('rejoins after a closed socket, and waits long after a refused join', async () => {
  const { sockets, open, say } = fake();
  const ring = jest.fn();
  const stop = listen((async () => granted()) as never, ring, open);
  await settle();
  sockets[0]!.onclose!();
  await jest.advanceTimersByTimeAsync(2000);
  sockets[1]!.onopen!();
  say(reply('ok'));
  expect(ring).toHaveBeenCalledTimes(1);
  sockets[1]!.onclose!();
  await jest.advanceTimersByTimeAsync(2000);
  sockets[2]!.onopen!();
  say(reply('error'));
  await jest.advanceTimersByTimeAsync(29 * 60_000);
  expect(sockets).toHaveLength(3);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(4);
  stop();
});

it('keeps a signal that came during a request, and makes many into one wait', async () => {
  const it = bell();
  const seen = it.count();
  it.ring();
  it.ring();
  let done = false;
  void it.wait(2000, seen, 1000).then(() => (done = true));
  await jest.advanceTimersByTimeAsync(999);
  expect(done).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  expect(done).toBe(true);

  done = false;
  void it.wait(2000, it.count(), 1000).then(() => (done = true));
  await jest.advanceTimersByTimeAsync(1500);
  expect(done).toBe(false);
  it.ring();
  await settle();
  expect(done).toBe(true);
});

/** A token that is renewed a minute after joining, and a renewal that answers only when told to. */
function slowRenewal() {
  const short = () => ({ ...granted(), expires_at: Date.now() / 1000 + 100 });
  const held: (() => void)[] = [];
  let calls = 0;
  const call = () => {
    calls += 1;
    if (calls !== 2) return Promise.resolve(short());
    return new Promise((done) => held.push(() => done(short())));
  };
  return { call: call as never, answer: () => held.forEach((done) => done()), calls: () => calls };
}

/** A minute in which every heartbeat is answered, so the socket stays and its token comes up for renewal. */
async function aMinute(say: (frame: unknown[]) => void) {
  for (let tick = 0; tick < 3; tick++) {
    await jest.advanceTimersByTimeAsync(20_000);
    say([null, '2', 'phoenix', 'phx_reply', { status: 'ok' }]);
  }
}

it('asks for no more tokens once stopped during a renewal', async () => {
  const { sockets, open, say } = fake();
  const { call, answer, calls } = slowRenewal();
  const stop = listen(call, () => {}, open);
  await settle();
  sockets[0]!.onopen!();
  await aMinute(say);
  expect(sockets).toHaveLength(1);
  expect(calls()).toBe(2);
  stop();
  answer();
  await jest.advanceTimersByTimeAsync(10 * 60_000);
  expect(calls()).toBe(2);
});

it('keeps one renewal going when the socket was replaced during one', async () => {
  const { sockets, open, say } = fake();
  const { call, answer } = slowRenewal();
  const stop = listen(call, () => {}, open);
  await settle();
  sockets[0]!.onopen!();
  await aMinute(say);
  sockets[0]!.onclose!();
  await jest.advanceTimersByTimeAsync(2000);
  sockets[1]!.onopen!();
  answer();
  await settle();
  expect(sockets[1]!.sent.map((frame) => frame[3])).toEqual(['phx_join']);
  stop();
});

it('reconnects when a heartbeat is not answered', async () => {
  const { sockets, open } = fake();
  const stop = listen((async () => granted()) as never, () => {}, open);
  await settle();
  sockets[0]!.onopen!();
  await jest.advanceTimersByTimeAsync(50_000);
  expect(sockets[0]!.closed).toBe(true);
  await jest.advanceTimersByTimeAsync(2000);
  expect(sockets).toHaveLength(2);
  stop();
});

it('closes the listener on sign-out, a stale sign-in or the background, and opens one per sign-in', () => {
  const stopped: string[] = [];
  const started: string[] = [];
  const hear = hearer((of: string) => (started.push(of), () => void stopped.push(of)));
  hear('one');
  hear('one');
  hear(null);
  hear('one');
  hear('two');
  hear(null);
  expect(started).toEqual(['one', 'one', 'two']);
  expect(stopped).toEqual(['one', 'one', 'two']);
});
