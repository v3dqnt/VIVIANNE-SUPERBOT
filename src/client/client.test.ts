import { health, hubAddress, hubClient, HubError, hubSignIn, pictureOf } from './hub';

const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as Response;

function hub(routes: Record<string, Response>) {
  const onRefused = jest.fn();
  const get = jest.fn(async (url: string | URL | Request, _init?: RequestInit) => {
    const found = routes[String(url).replace('https://hub.test', '')];
    if (!found) throw new TypeError('offline');
    return found;
  });
  return { client: hubClient({ base: 'https://hub.test', token: 'test-token', onRefused, fetch: get }), get, onRefused };
}

test('only a plain https address is used', () => {
  expect(hubAddress(' https://hub.test/ ')).toBe('https://hub.test');
  for (const bad of [undefined, '', 'http://hub.test', 'https://user@hub.test', 'https://hub.test?t=1', 'hub.test']) {
    expect(hubAddress(bad)).toBeNull();
  }
});

test('the account comes from the service', async () => {
  const { client, get } = hub({
    '/v1/me': reply(200, { user: 'u1', name: 'Tester', bio: 'Hi', avatar: 'u1/avatar-12.png', banner: 'u2/banner-1.png' }),
    '/v1/usage': reply(200, { rows: [{ requests: 2 }, { requests: 3 }] }),
  });
  await expect(client.account()).resolves.toEqual({
    user: 'u1', name: 'Tester', bio: 'Hi', requests: 5, banner: null,
    picture: 'https://qlanrjfdgqeqxnznebnq.supabase.co/storage/v1/object/public/profiles/u1/avatar-12.png',
  });
  expect(get.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-store', redirect: 'error', headers: { Authorization: 'Bearer test-token' } });
});

test('a redirected sign-in response is rejected', async () => {
  const get = jest.fn(async (_url: string | URL | Request, _init?: RequestInit) => ({
    ...reply(200, { token: 'unexpected' }),
    redirected: true,
  } as Response));
  const body = { code: 'c', code_verifier: 'v', redirect_uri: 'vivianne://callback' };
  await expect(hubSignIn('https://hub.test', get).exchange(body)).rejects.toThrow('redirected');
  expect(get.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-store', redirect: 'error' });
});

test('a picture is only ever the own one, in the public folder', () => {
  for (const bad of [null, 7, '', 'u1/avatar-1.svg', 'u1/avatar-../../x.png', 'u1/banner-1.png', 'u11/avatar-1.png', 'https://evil.co/u1/avatar-1.png', 'u1/avatar-1.png?x']) expect(pictureOf('u1', 'avatar', bad)).toBeNull();
});

test('a refused token is forgotten and not sent again', async () => {
  const none = reply(401, { error: 'sign in first' });
  const { client, get, onRefused } = hub({ '/v1/me': none, '/v1/threads': none, '/v1/usage': none });
  await expect(client.account()).rejects.toMatchObject({ status: 401, message: 'sign in first' });
  expect(onRefused).toHaveBeenCalledTimes(1);
  const { length } = get.mock.calls;
  await expect(client.account()).rejects.toMatchObject({ status: 401 });
  expect(get.mock.calls).toHaveLength(length);
});

test('limits and lost connections are said plainly', async () => {
  const slow = reply(429, { error: 'too many requests', retry_after: 7 });
  const limited = hub({ '/v1/me': slow, '/v1/threads': slow, '/v1/usage': slow });
  await expect(limited.client.account()).rejects.toMatchObject({ status: 429, retryAfter: 7 });
  // Usage failing does not make a signed-in person look signed out.
  const half = hub({ '/v1/me': reply(200, { user: 'u1', name: null }) });
  await expect(half.client.account()).resolves.toEqual({ user: 'u1', name: null, bio: '', picture: null, banner: null, requests: null });
  await expect(hub({}).client.account()).rejects.toBeInstanceOf(HubError);
});

test('a token that ran out is replaced once for all calls, and only without another one the person is asked', async () => {
  let good = 'second';
  const get = jest.fn(async (_url: string, { headers }: RequestInit) => reply((headers as Record<string, string>).Authorization === `Bearer ${good}` ? 200 : 401, { user: 'u' }));
  const renew = jest.fn(async (): Promise<string | null> => good);
  const onRefused = jest.fn();
  const client = hubClient({ base: 'https://hub.test', token: 'first', renew, onRefused, fetch: get as never });
  await Promise.all([client.call('GET', '/v1/me'), client.call('GET', '/v1/me')]);
  expect([renew.mock.calls.length, onRefused.mock.calls.length]).toEqual([1, 0]);
  good = 'third';
  renew.mockResolvedValue(null);
  await expect(client.call('GET', '/v1/me')).rejects.toMatchObject({ status: 401 });
  expect(onRefused).toHaveBeenCalledTimes(1);
});

test('health sends no token, and sign-out forgets it even offline', async () => {
  const up = hub({ '/v1/health': reply(200, { ok: true }) });
  await expect(health('https://hub.test', up.get)).resolves.toBe(true);
  expect(up.get.mock.calls[0]?.[1]?.headers).toEqual({});
  const offline = hub({});
  await expect(health('https://hub.test', offline.get)).resolves.toBe(false);
  await expect(offline.client.signOut()).rejects.toBeInstanceOf(HubError);
  await expect(offline.client.account()).rejects.toMatchObject({ status: 401 });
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
