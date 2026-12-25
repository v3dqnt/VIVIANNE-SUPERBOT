import { gzipSync, strToU8 } from 'fflate';

import { OPEN_MS } from '../logic/approvals';
import { hubAddress, hubClient, HubError, hubSignIn } from './hub';
import { sampleClient } from './sample';

const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as Response;

function hub(routes: Record<string, Response>, token: string | null = 'test-token') {
  const onSignedOut = jest.fn(async () => {});
  const get = jest.fn(async (url: string | URL | Request, _init?: RequestInit) => {
    const found = routes[String(url).replace('https://hub.test', '')];
    if (!found) throw new TypeError('offline');
    return found;
  });
  return { client: hubClient({ base: 'https://hub.test', token, onSignedOut, fetch: get }), get, onSignedOut };
}

test('only a plain https address is used', () => {
  expect(hubAddress(' https://hub.test/ ')).toBe('https://hub.test');
  for (const bad of [undefined, '', 'http://hub.test', 'https://user@hub.test', 'https://hub.test?t=1', 'hub.test']) {
    expect(hubAddress(bad)).toBeNull();
  }
});

test('the account comes from the hub, and only the account is marked live', async () => {
  const { client, get } = hub({
    '/v1/me': reply(200, { user: 'u1', name: 'Tester' }),
    '/v1/usage': reply(200, { rows: [{ requests: 2 }, { requests: 3 }] }),
  });
  await expect(client.account()).resolves.toEqual({ user: 'u1', name: 'Tester', requests: 5 });
  expect([...client.live]).toEqual(['account']);
  expect(get.mock.calls[0]?.[1]).toMatchObject({ headers: { Authorization: 'Bearer test-token' } });
});

test('a refused token is forgotten and not sent again', async () => {
  const none = reply(401, { error: 'sign in first' });
  const { client, onSignedOut } = hub({ '/v1/me': none, '/v1/threads': none, '/v1/usage': none });
  await expect(client.account()).rejects.toMatchObject({ status: 401, message: 'sign in first' });
  expect(onSignedOut).toHaveBeenCalled();
  await expect(client.account()).resolves.toBeNull();
});

test('limits and lost connections are said plainly', async () => {
  const slow = reply(429, { error: 'too many requests', retry_after: 7 });
  const limited = hub({ '/v1/me': slow, '/v1/threads': slow, '/v1/usage': slow });
  await expect(limited.client.account()).rejects.toMatchObject({ status: 429, retryAfter: 7 });
  // Usage failing does not make a signed-in person look signed out.
  const half = hub({ '/v1/me': reply(200, { user: 'u1', name: null }) });
  await expect(half.client.account()).resolves.toEqual({ user: 'u1', name: null, requests: null });
  await expect(hub({}).client.account()).rejects.toBeInstanceOf(HubError);
  await expect(hub({}).client.health()).resolves.toBe(false);
});

test('health sends no token, and sign-out forgets it even offline', async () => {
  const up = hub({ '/v1/health': reply(200, { ok: true }) });
  await expect(up.client.health()).resolves.toBe(true);
  expect(up.get.mock.calls[0]?.[1]?.headers).toEqual({});
  const offline = hub({});
  await expect(offline.client.signOut()).rejects.toBeInstanceOf(HubError);
  expect(offline.onSignedOut).toHaveBeenCalled();
});

test('sample data keeps the bot rules', async () => {
  const client = sampleClient(Date.now, 0);
  expect(client.live.size).toBe(0);
  for (const asked of await client.approvals()) {
    expect(asked.kind === 'call' && asked.tool).toMatch(/^mcp__(?!browser__|computer__)/);
  }
  const unasked = (await client.history()).filter((m) => m.from === 'bot');
  for (const { at } of unasked) {
    const hour = new Date(at).getHours();
    expect(hour >= 8 && hour < 22).toBe(true);
  }
  let text = '';
  await client.send({ text: 'hi' }, (now) => (text = now.text ?? text));
  expect(text).toContain('sample');
});

test('a sample question is answered once and not after a day', async () => {
  let time = Date.now();
  const client = sampleClient(() => time, 0);
  await client.decide('1', 'allow');
  await expect(client.decide('1', 'allow')).rejects.toThrow();
  time += OPEN_MS;
  await expect(client.decide('2', 'refuse')).rejects.toThrow();
  await expect(client.approvals()).resolves.toEqual([]);
});

const packed = (thread: unknown) => btoa(String.fromCharCode(...gzipSync(strToU8(JSON.stringify(thread)))));

test('a conversation from the computer is read, and fetched again only when it changed', async () => {
  const listed = (rev: number) => ({ threads: [{ id: 't1', rev, title: 'Fix it', updated_at: 5, deleted: false }, { id: 't2', rev: 9, title: '', updated_at: 4, deleted: true }] });
  const routes: Record<string, Response> = {
    '/v1/threads': reply(200, listed(1)),
    '/v1/threads/t1': reply(200, { rev: 1, body: packed({ history: [{ role: 'user', text: 'Hi' }] }) }),
  };
  const { client, get } = hub(routes);
  await expect(client.conversations()).resolves.toEqual([{ id: 't1', rev: 1, title: 'Fix it', at: 5 }]);
  const bodies = () => get.mock.calls.filter(([url]) => String(url).endsWith('/t1')).length;
  expect((await client.conversation('t1')).said.map((s) => s.text)).toEqual(['Hi']);
  await client.conversation('t1');
  expect(bodies()).toBe(1);
  routes['/v1/threads'] = reply(200, listed(2));
  routes['/v1/threads/t1'] = reply(200, { rev: 2, body: packed({ history: [{ role: 'user', text: 'Hi' }, { role: 'assistant', text: 'Hello' }] }) });
  expect((await client.conversation('t1')).said).toHaveLength(2);
  expect(bodies()).toBe(2);
  await expect(client.conversation('t2')).rejects.toMatchObject({ status: 404 });
});

test('signing in sends exactly what the service takes, and no token', async () => {
  const get = jest.fn(async (_url: string | URL | Request, _init?: RequestInit) => reply(200, { token: 'vivs_x', user: 'u1' }));
  const body = { code: 'c', code_verifier: 'v', redirect_uri: 'vivianne://callback' };
  await expect(hubSignIn('https://hub.test', get).exchange(body)).resolves.toBe('vivs_x');
  const sent = get.mock.calls[0]![1]!;
  expect(JSON.parse(String(sent.body))).toEqual(body);
  expect(sent.headers).toEqual({ 'Content-Type': 'application/json' });
  const empty = jest.fn(async () => reply(200, {}));
  await expect(hubSignIn('https://hub.test', empty).exchange(body)).rejects.toBeInstanceOf(HubError);
});
