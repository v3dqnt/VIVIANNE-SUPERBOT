import { again, githubProblem, type In, next, Refused, type Step, type Up, why } from './account';

/** A stand-in for Clerk that says what was asked of it. */
function clerk(after: Record<string, string>, ways: string[] = [], refuse: Record<string, unknown> = {}) {
  const asked: string[] = [];
  const run = (name: string) => async (p?: unknown) => {
    asked.push(p ? `${name} ${JSON.stringify(p)}` : name);
    if (refuse[name]) return { error: refuse[name] };
    if (after[name]) signIn.status = signUp.status = after[name];
    return { error: null };
  };
  const signIn = {
    status: 'needs_identifier',
    supportedSecondFactors: ways.map((strategy) => ({ strategy })),
    password: run('password'),
    create: run('create'),
    mfa: { sendEmailCode: run('send'), verifyEmailCode: run('verify'), verifyTOTP: run('totp') },
    resetPasswordEmailCode: { sendCode: run('sendReset'), verifyCode: run('verifyReset'), submitPassword: run('submit') },
    finalize: run('finalize'),
  };
  const signUp = { status: 'missing', password: run('newPassword'), verifications: { sendEmailCode: run('sendNew'), verifyEmailCode: run('verifyNew') }, finalize: run('finalizeNew') };
  return { asked, signIn: signIn as In, signUp: signUp as Up, names: () => asked.map((a) => a.split(' ')[0]) };
}
const typed = { email: ' a@example.com ', password: 'correct horse', code: '123 456' };
const walk = async (c: ReturnType<typeof clerk>, step: Step, times: number) => {
  for (let i = 0; i < times; i++) step = await next(step, typed, c.signIn, c.signUp);
  return step;
};

test('a password signs in, and the address is sent without its spaces', async () => {
  const c = clerk({ password: 'complete' });
  expect(await walk(c, { at: 'in' }, 1)).toEqual({ at: 'done' });
  expect(c.asked[0]).toContain('"identifier":"a@example.com"');
  expect(c.names()).toEqual(['password', 'finalize']);
});

test('a phone not seen before asks for the emailed code', async () => {
  const c = clerk({ password: 'needs_client_trust', verify: 'complete' }, ['email_code']);
  expect(await walk(c, { at: 'in' }, 1)).toEqual({ at: 'code', for: 'device' });
  expect(await walk(c, { at: 'code', for: 'device' }, 1)).toEqual({ at: 'done' });
  expect(c.names()).toEqual(['password', 'send', 'verify', 'finalize']);
});

test('an authenticator app is asked before an email', async () => {
  const c = clerk({ password: 'needs_second_factor', totp: 'complete' }, ['email_code', 'totp']);
  expect(await walk(c, { at: 'in' }, 2)).toEqual({ at: 'done' });
  expect(c.names()).toEqual(['password', 'totp', 'finalize']);
});

test('a new account proves its address first', async () => {
  const c = clerk({ verifyNew: 'complete' });
  expect(await walk(c, { at: 'up' }, 2)).toEqual({ at: 'done' });
  expect(c.names()).toEqual(['newPassword', 'sendNew', 'verifyNew', 'finalizeNew']);
});

test('a forgotten password: the code, a new one, and other sessions end', async () => {
  const c = clerk({ verifyReset: 'needs_new_password', submit: 'complete' });
  expect(await walk(c, { at: 'forgot' }, 2)).toEqual({ at: 'password' });
  expect(await walk(c, { at: 'password' }, 1)).toEqual({ at: 'done' });
  expect(c.asked.find((a) => a.startsWith('submit'))).toContain('"signOutOfOtherSessions":true');
});

test('what is not typed right is said before Clerk is asked', async () => {
  const c = clerk({});
  await expect(next({ at: 'in' }, { ...typed, email: 'me' }, c.signIn, c.signUp)).rejects.toThrow('email');
  await expect(next({ at: 'up' }, { ...typed, password: '' }, c.signIn, c.signUp)).rejects.toThrow('password');
  await expect(next({ at: 'code', for: 'new' }, { ...typed, code: '12' }, c.signIn, c.signUp)).rejects.toThrow('six digits');
  expect(c.asked).toEqual([]);
});

test('a refusal keeps the step, and a step the app lacks is said', async () => {
  const wrong = clerk({}, [], { password: { errors: [{ code: 'form_password_incorrect' }] } });
  await expect(next({ at: 'in' }, typed, wrong.signIn, wrong.signUp)).rejects.toThrow('That password is not right.');
  const odd = clerk({ password: 'needs_second_factor' }, ['phone_code']);
  await expect(next({ at: 'in' }, typed, odd.signIn, odd.signUp)).rejects.toThrow(Refused);
  expect(why({ message: 'Network request failed' })).toContain('connection');
});

test('a code is sent again only where one was', async () => {
  const c = clerk({});
  for (const step of [{ at: 'code', for: 'new' }, { at: 'code', for: 'reset' }, { at: 'code', for: 'device' }, { at: 'code', for: 'app' }, { at: 'in' }] as Step[]) await again(step, c.signIn, c.signUp);
  expect(c.names()).toEqual(['sendNew', 'sendReset', 'send']);
});

test('explains a disabled GitHub provider without exposing Clerk internals', () => {
  expect(githubProblem({ status: 422, errors: [{ code: 'form_param_value_invalid',
    longMessage: 'oauth_github does not match one of the allowed values for parameter strategy' }] })).toMatch(/GitHub sign-in is unavailable/);
  expect(githubProblem({ errors: [{ code: 'form_param_value_invalid', meta: { paramName: 'redirect_url' } }] })).toMatch(/mobile sign-in link/);
  expect(githubProblem({ status: 429 })).toBeUndefined();
  expect(githubProblem(null)).toBeUndefined();
});
