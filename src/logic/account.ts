/**
 * Signing in to a Vivianne account, and making one, without leaving the app: which step comes next, and what to say
 * when one fails. Clerk does the checking; a password goes to it and is kept nowhere here.
 */

type Done = Promise<{ error: unknown }>;
/** The parts of Clerk's sign-in that are used. */
export type In = {
  readonly status: string | null;
  readonly supportedSecondFactors: { strategy: string }[];
  password(p: { identifier: string; password: string }): Done;
  create(p: { identifier: string }): Done;
  mfa: { sendEmailCode(): Done; verifyEmailCode(p: { code: string }): Done; verifyTOTP(p: { code: string }): Done };
  resetPasswordEmailCode: { sendCode(): Done; verifyCode(p: { code: string }): Done; submitPassword(p: { password: string; signOutOfOtherSessions?: boolean }): Done };
  finalize(): Done;
};
export type Up = {
  readonly status: string | null;
  password(p: { emailAddress: string; password: string }): Done;
  verifications: { sendEmailCode(): Done; verifyEmailCode(p: { code: string }): Done };
  finalize(): Done;
};

/** `code` is waiting for: the address of a new account, a phone not seen before, an authenticator app, or a new password. */
export type Step = { at: 'in' | 'up' | 'forgot' | 'password' | 'done' } | { at: 'code'; for: 'new' | 'device' | 'app' | 'reset' };
export type Typed = { email: string; password: string; code: string };

export class Refused extends Error {}

const SAID: Record<string, string> = {
  form_identifier_not_found: 'There is no account with that email. You can create one.',
  form_password_incorrect: 'That password is not right.',
  form_identifier_exists: 'There is already an account with that email. Sign in instead.',
  form_code_incorrect: 'That code is not right.',
  verification_expired: 'That code is too old. Send a new one.',
  native_api_disabled: 'Vivianne accounts do not take sign-ins from the app yet.',
};

/** What went wrong, in words for the person. */
export function why(error: unknown): string {
  const { errors, message } = (error ?? {}) as { errors?: { code?: string; longMessage?: string; message?: string }[]; message?: string };
  const first = errors?.[0];
  if (first) return SAID[first.code ?? ''] ?? first.longMessage ?? first.message ?? 'That did not work. Try again.';
  if (/network|fetch|offline/i.test(message ?? '')) return 'The sign-in service could not be reached. Check your connection and try again.';
  return message || 'That did not work. Try again.';
}

async function must(run: Done): Promise<void> {
  const { error } = await run;
  if (error) throw new Refused(why(error));
}

/** What an accepted password or code leads to. */
async function onwards(signIn: In): Promise<Step> {
  if (signIn.status === 'complete') {
    await must(signIn.finalize());
    return { at: 'done' };
  }
  if (signIn.status === 'needs_new_password') return { at: 'password' };
  // A phone Clerk has not seen before, or an account with a second step.
  if (signIn.status === 'needs_client_trust' || signIn.status === 'needs_second_factor') {
    const ways = signIn.supportedSecondFactors.map((f) => f.strategy);
    if (ways.includes('totp')) return { at: 'code', for: 'app' };
    if (ways.includes('email_code')) {
      await must(signIn.mfa.sendEmailCode());
      return { at: 'code', for: 'device' };
    }
  }
  throw new Refused('This account needs a step the app does not have. Finish it on the Vivianne website.');
}

/** Does what the button of `step` says, and gives the step after it. */
export async function next(step: Step, typed: Typed, signIn: In, signUp: Up): Promise<Step> {
  const email = typed.email.trim();
  const code = typed.code.replace(/\s/g, '');
  const { password } = typed;
  if (step.at === 'code' && !/^\d{6}$/.test(code)) throw new Refused('Type the six digits.');
  if (['in', 'up', 'forgot'].includes(step.at) && !/^\S+@\S+\.\S+$/.test(email)) throw new Refused('Type your email address.');
  if (['in', 'up', 'password'].includes(step.at) && !password) throw new Refused('Type a password.');
  switch (step.at) {
    case 'in':
      await must(signIn.password({ identifier: email, password }));
      return onwards(signIn);
    case 'up':
      await must(signUp.password({ emailAddress: email, password }));
      await must(signUp.verifications.sendEmailCode());
      return { at: 'code', for: 'new' };
    case 'forgot':
      await must(signIn.create({ identifier: email }));
      await must(signIn.resetPasswordEmailCode.sendCode());
      return { at: 'code', for: 'reset' };
    case 'password':
      await must(signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true }));
      return onwards(signIn);
    case 'code':
      if (step.for === 'new') {
        await must(signUp.verifications.verifyEmailCode({ code }));
        if (signUp.status !== 'complete') throw new Refused('This account needs a step the app does not have. Finish it on the Vivianne website.');
        await must(signUp.finalize());
        return { at: 'done' };
      }
      if (step.for === 'reset') await must(signIn.resetPasswordEmailCode.verifyCode({ code }));
      else if (step.for === 'app') await must(signIn.mfa.verifyTOTP({ code }));
      else await must(signIn.mfa.verifyEmailCode({ code }));
      return onwards(signIn);
    case 'done':
      return step;
  }
}

/** Sends the emailed code once more. */
export async function again(step: Step, signIn: In, signUp: Up): Promise<void> {
  if (step.at !== 'code' || step.for === 'app') return;
  await must(step.for === 'new' ? signUp.verifications.sendEmailCode() : step.for === 'reset' ? signIn.resetPasswordEmailCode.sendCode() : signIn.mfa.sendEmailCode());
}

/** Only classify failures from starting GitHub SSO, never the Hub session exchange. */
export function githubProblem(error: unknown): string | undefined {
  const errors = (error as { errors?: { code?: string; longMessage?: string; meta?: { paramName?: string } }[] } | null)?.errors;
  if (!Array.isArray(errors)) return;
  for (const item of errors) {
    if (item?.code !== 'form_param_value_invalid') continue;
    const field = item.meta?.paramName;
    if (field === 'strategy' || /oauth_github/i.test(item.longMessage ?? ''))
      return 'GitHub sign-in is unavailable on this service. Use email to continue.';
    if (field === 'redirect_url' || /redirect_url/i.test(item.longMessage ?? ''))
      return 'This service does not accept the mobile sign-in link. Use email to continue.';
  }
}
