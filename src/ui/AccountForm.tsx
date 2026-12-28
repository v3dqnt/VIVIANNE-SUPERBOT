import { makeRedirectUri } from 'expo-auth-session';
import { useSSO, useClerk, useSignIn, useSignUp } from '@clerk/expo';
import { type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';

import { again, githubProblem, next, Refused, type Step, type Typed, why } from '../logic/account';
import { explain } from '../logic/signIn';
import { Button, Round, T, TYPE, usePalette } from './kit';
import { Shards } from './Shards';
import { useApp } from './state';

const WORDS: Record<string, { title: string; lead?: string; button: string }> = {
  in: { title: 'Welcome back', button: 'Sign in' },
  up: { title: 'Create your account', button: 'Create account' },
  forgot: { title: 'Reset your password', lead: 'We will email you a code.', button: 'Send code' },
  password: { title: 'Choose a new password', lead: 'Your other devices will have to sign in again.', button: 'Save and sign in' },
  new: { title: 'Check your email', button: 'Verify' },
  device: { title: 'Check your email', button: 'Continue' },
  app: { title: 'Enter your code', lead: 'Your authenticator app shows it.', button: 'Continue' },
  reset: { title: 'Check your email', button: 'Continue' },
};
const EMPTY: Typed = { email: '', password: '', code: '' };
const DIGITS = 6;

/** Words that do something, with room around them for a finger. */
function Link({ label, quiet, disabled, onPress }: { label: string; quiet?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.6 : 1 })}>
      <T type={quiet ? 'small' : 'strong'} tone={quiet ? 'muted' : 'ink'}>{label}</T>
    </Pressable>
  );
}

/** A field that keeps its name while it is typed in. */
function Entry({ label, end, ref, ...rest }: TextInputProps & { label: string; end?: ReactNode; ref?: React.Ref<TextInputInstance> }) {
  const palette = usePalette();
  const [on, setOn] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1.5, borderColor: on ? palette.muted : palette.surface1, backgroundColor: palette.surface1, paddingRight: end ? 4 : 0 }}>
      <View style={{ flex: 1 }}>
        <T type="label" tone="muted" aria-hidden style={{ position: 'absolute', top: 10, left: 16 }}>
          {label}
        </T>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          selectionColor={palette.muted}
          autoCapitalize="none"
          autoCorrect={false}
          {...rest}
          onFocus={() => setOn(true)}
          onBlur={() => setOn(false)}
          style={[TYPE.body, { minHeight: 64, paddingHorizontal: 16, paddingTop: 28, paddingBottom: 8, color: palette.ink }]}
        />
      </View>
      {end}
    </View>
  );
}

/** Six boxes over one field, so a code that is pasted or filled in by the phone lands whole. */
function Code({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (to: string) => void }) {
  const palette = usePalette();
  return (
    <View>
      <View aria-hidden style={{ flexDirection: 'row', gap: 8 }}>
        {Array.from({ length: DIGITS }, (_, i) => (
          <View key={i} style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 1.5, borderColor: i === value.length ? palette.muted : palette.surface1, backgroundColor: palette.surface1, alignItems: 'center', justifyContent: 'center' }}>
            <T type="heading" style={{ fontVariant: ['tabular-nums'] }}>
              {value[i] ?? ''}
            </T>
          </View>
        ))}
      </View>
      <TextInput
        autoFocus
        caretHidden
        accessibilityLabel="Six-digit code"
        value={value}
        editable={!disabled}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, DIGITS))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.02, color: 'transparent' }}
      />
    </View>
  );
}

/** The Vivianne account, one step at a time: sign in, create an account, or choose a new password. */
export function AccountForm({ onClose }: { onClose: () => void }) {
  const { engine } = useApp();
  const clerk = useClerk();
  const { startSSOFlow } = useSSO();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<Step>({ at: 'in' });
  const [typed, setTyped] = useState<Typed>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState<{ text: string; good?: boolean } | null>(null);
  const password = useRef<TextInputInstance>(null);
  const name = step.at === 'code' ? step.for : step.at;
  const { title, lead, button } = WORDS[name] ?? WORDS.in!;

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    try {
      await work();
    } catch (error) {
      const { status } = error as { status?: number };
      setSaid({ text: error instanceof Refused ? error.message : status === undefined ? why(error) : explain(error) });
    } finally {
      setBusy(false);
    }
  }
  const github = () => run(async () => {
    const result = await startSSOFlow({
      strategy: 'oauth_github',
      redirectUrl: makeRedirectUri({ scheme: 'vivianne', path: 'sso-callback' }),
    }).catch((error: unknown) => {
      const message = githubProblem(error);
      if (message) throw new Refused(message);
      throw error;
    });
    if (result.authSessionResult?.type === 'cancel' || result.authSessionResult?.type === 'dismiss') return;
    if (!result.createdSessionId || !result.setActive)
      throw new Refused('GitHub sign-in needs another step. Try signing in with your email.');
    await result.setActive({ session: result.createdSessionId });
    await engine.signedInWithClerk();
  });
  const go = (now = typed) =>
    run(async () => {
      if (!clerk.loaded) throw new Refused('The sign-in service could not be reached. Check your connection and try again.');
      // One left over from a try that got no further would be refused as "already signed in".
      if (clerk.session) await clerk.signOut();
      const to = await next(step, now, signIn, signUp);
      setShown(false);
      if (to.at !== 'done') {
        setStep(to);
        setTyped((was) => ({ ...was, code: '', password: '' }));
        return;
      }
      setTyped((was) => ({ ...EMPTY, email: was.email }));
      setStep({ at: 'in' });
      await engine.signedInWithClerk();
    });
  const turn = (at: 'in' | 'up' | 'forgot') => {
    setStep({ at });
    setSaid(null);
    setShown(false);
    setTyped((was) => ({ ...EMPTY, email: was.email }));
  };
  const set = (part: Partial<Typed>) => {
    setSaid(null);
    setTyped((was) => ({ ...was, ...part }));
  };
  const fresh = step.at === 'up' || step.at === 'password';
  // The account knows this phone already, and only the last step, at our own service, is missing.
  const known = step.at === 'in' && clerk.session ? (clerk.user?.primaryEmailAddress?.emailAddress ?? 'your account') : null;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, marginLeft: -4, marginRight: -12 }}>
        <Shards state={busy ? 'thinking' : 'resting'} size={52} />
        <Round label="Close" icon="close" fill="transparent" onPress={onClose} />
      </View>
      <View accessibilityLiveRegion="polite" style={{ paddingTop: 20, paddingBottom: 24, gap: 6 }}>
        <T type="title">{title}</T>
        {(lead || step.at === 'code') && <T tone="muted">{lead ?? `Enter the code we sent to\n${typed.email.trim()}`}</T>}
      </View>

      {known ? (
        <Button label={busy ? 'Signing in…' : `Continue as ${known}`} kind="primary" disabled={busy} onPress={() => void run(() => engine.signedInWithClerk())} />
      ) : (
        <View style={{ gap: 10 }}>
          {(step.at === 'in' || step.at === 'up') && <>
            <Button label="Continue with GitHub" disabled={busy} onPress={() => void github()} />
            <T type="small" tone="muted" style={{ textAlign: 'center', paddingVertical: 6 }}>or use email</T>
          </>}
          {(step.at === 'in' || step.at === 'up' || step.at === 'forgot') && (
            <Entry
              label="Email"
              value={typed.email}
              editable={!busy}
              onChangeText={(email) => set({ email })}
              keyboardType="email-address"
              autoComplete="email"
              returnKeyType={step.at === 'forgot' ? 'send' : 'next'}
              submitBehavior={step.at === 'forgot' ? 'blurAndSubmit' : 'submit'}
              onSubmitEditing={() => (step.at === 'forgot' ? void go() : password.current?.focus())}
            />
          )}
          {(step.at === 'in' || fresh) && (
            <Entry
              ref={password}
              key={fresh ? 'new' : 'old'}
              label={fresh ? 'New password' : 'Password'}
              value={typed.password}
              editable={!busy}
              onChangeText={(text) => set({ password: text })}
              secureTextEntry={!shown}
              autoComplete={fresh ? 'new-password' : 'current-password'}
              returnKeyType="go"
              onSubmitEditing={() => void go()}
              end={<Round label={shown ? 'Hide password' : 'Show password'} icon={shown ? 'eyeOff' : 'eye'} fill="transparent" onPress={() => setShown(!shown)} />}
            />
          )}
          {step.at === 'code' && (
            <Code
              value={typed.code}
              disabled={busy}
              onChange={(code) => {
                set({ code });
                if (code.length === DIGITS) void go({ ...typed, code });
              }}
            />
          )}
        </View>
      )}

      {/* What went wrong takes the room that is there already, so the button stays where the finger is. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52 }}>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, paddingVertical: 8 }}>
          {said && (
            <T type="small" tone={said.good ? 'muted' : 'warning'}>
              {said.text}
            </T>
          )}
        </View>
        {step.at === 'in' && !known && <Link quiet label="Forgot password?" disabled={busy} onPress={() => turn('forgot')} />}
      </View>
      {!known && (
        <Button label={busy ? 'One moment…' : button} kind="primary" disabled={busy} onPress={() => void go()} />
      )}

      <View style={{ flexGrow: 1, minHeight: 16 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 }}>
        {known ? (
          <Link label="Use another account" disabled={busy} onPress={() => void run(() => clerk.signOut())} />
        ) : step.at === 'in' ? (
          <>
            <T tone="muted">New here?</T>
            <Link label="Create an account" disabled={busy} onPress={() => turn('up')} />
          </>
        ) : step.at === 'code' && step.for !== 'app' ? (
          <>
            <T tone="muted">No code?</T>
            <Link
              label="Send a new one"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await again(step, signIn, signUp);
                  setSaid({ text: 'A new code is on its way.', good: true });
                })
              }
            />
          </>
        ) : null}
      </View>
      {step.at !== 'in' && (
        <View style={{ alignItems: 'center' }}>
          <Link quiet={step.at === 'code'} label={step.at === 'up' ? 'I have an account' : 'Back to sign in'} disabled={busy} onPress={() => turn('in')} />
        </View>
      )}
    </ScrollView>
  );
}
