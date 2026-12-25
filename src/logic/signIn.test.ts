import { challenge, type Deps, type Exchange, readCallback, signInFlow } from './signIn';

const { createHash } = jest.requireActual('crypto');
const sha256 = async (text: string) => createHash('sha256').update(text).digest('base64');
const provider = { authorize_endpoint: 'https://id.test/oauth/authorize', client_id: 'client', scope: 'openid profile' };

function setup(over: Partial<Deps> = {}) {
  let seed = 0;
  let time = 0;
  const opened: URL[] = [];
  const deps = {
    provider: jest.fn(async () => provider),
    exchange: jest.fn(async (_body: Exchange) => 'token'),
    signedIn: jest.fn(async () => {}),
    open: jest.fn(async (url: string): Promise<string | null> => {
      opened.push(new URL(url));
      return `vivianne://callback?code=good&state=${opened[0]!.searchParams.get('state')}`;
    }),
    random: (n: number) => new Uint8Array(n).fill(++seed),
    sha256,
    now: () => time,
    wait: async () => {},
  };
  return { flow: signInFlow({ ...deps, ...over }), deps, opened, later: (ms: number) => (time += ms) };
}

test('the challenge is the one in RFC 7636', async () => {
  expect(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', sha256)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('signs in, sending the verifier only to the service', async () => {
  const t = setup();
  await t.flow.start();
  const sent = t.deps.exchange.mock.calls;
  const { code_verifier: verifier, ...rest } = sent[0]![0];
  expect(rest).toEqual({ code: 'good', redirect_uri: 'vivianne://callback' });
  expect(verifier).toMatch(/^[\w-]{43}$/);
  const asked = t.opened[0]!;
  expect(asked.href).not.toContain(verifier);
  expect(asked.searchParams.get('code_challenge')).toBe(await challenge(verifier, sha256));
  expect(asked.searchParams.get('state')).not.toBe(verifier);
  expect(t.deps.signedIn).toHaveBeenCalledWith('token');
  expect(t.flow.state()).toEqual({ at: 'done' });
});

test('an answer that arrives twice, or late, counts once', async () => {
  const t = setup({ open: jest.fn(async () => null), random: (n) => new Uint8Array(n).fill(1) });
  await t.flow.start();
  expect(t.flow.state()).toMatchObject({ at: 'problem' });
  const state = btoa(String.fromCharCode(...new Uint8Array(32).fill(1))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await Promise.all([t.flow.deliver({ code: 'good', state }), t.flow.deliver({ code: 'good', state })]);
  expect(t.deps.exchange).toHaveBeenCalledTimes(1);
  expect(t.flow.state()).toEqual({ at: 'done' });
});

test('an answer without our state is ignored, and an old or unknown one starts nothing', async () => {
  const t = setup({ open: jest.fn(async () => 'vivianne://callback?code=evil&state=other') });
  await t.flow.start();
  expect(t.deps.exchange).not.toHaveBeenCalled();
  expect(t.flow.state()).toMatchObject({ text: 'The sign-in was not finished.' });
  const fresh = setup();
  await fresh.flow.deliver({ code: 'good', state: 'x' });
  expect(fresh.flow.state()).toMatchObject({ text: 'That sign-in was interrupted. Try again.' });
  expect(fresh.deps.exchange).not.toHaveBeenCalled();
});

test('two taps open one page', async () => {
  const t = setup();
  await Promise.all([t.flow.start(), t.flow.start()]);
  expect(t.deps.open).toHaveBeenCalledTimes(1);
});

test('each failure is said plainly, and can be tried again', async () => {
  const fail = (status: number, retryAfter?: number) => async () => Promise.reject(Object.assign(new Error('x'), { status, retryAfter }));
  for (const [over, words] of [
    [{ provider: fail(0) }, 'could not be reached'],
    [{ provider: fail(404) }, 'no sign-in set up'],
    [{ exchange: fail(400) }, 'from a phone yet'],
    [{ exchange: fail(401) }, 'did not accept'],
    [{ exchange: fail(429, 7) }, 'Wait 7 s'],
    [{ exchange: fail(503) }, 'has a problem'],
    [{ provider: async () => ({ ...provider, authorize_endpoint: 'http://id.test/a' }) }, 'did not finish'],
    [{ signedIn: async () => Promise.reject(new Error('no store')) }, 'did not finish'],
  ] as [Partial<Deps>, string][]) {
    const t = setup(over);
    await t.flow.start();
    expect(t.flow.state()).toMatchObject({ at: 'problem', text: expect.stringContaining(words) });
  }
});

test('only our own address is read', () => {
  expect(readCallback('vivianne://callback?code=a%2Fb&state=s&x=1')).toEqual({ code: 'a/b', state: 's' });
  for (const bad of ['vivianne://callback.evil?code=a', 'vivianne://other?code=a', 'https://x.test/callback?code=a', 'vivianne://callback?code=%zz']) {
    expect(readCallback(bad)).toBeNull();
  }
});
