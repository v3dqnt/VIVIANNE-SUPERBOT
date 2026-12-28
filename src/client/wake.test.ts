import { bell, listen, type Socket } from './wake';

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
