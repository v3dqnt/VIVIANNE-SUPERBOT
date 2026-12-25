import { useClerk, useSignIn, useSignUp } from '@clerk/expo';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';

import { again, next, Refused, type Step, type Typed, why } from '../logic/account';
import { explain } from '../logic/signIn';
import { Button, Field, T } from './kit';
import { useApp } from './state';

const WORDS: Record<string, { lead?: string; button: string }> = {
  in: { button: 'Sign in' },
  up: { lead: 'One account for the app, your computers and the website.', button: 'Create account' },
  forgot: { lead: 'We will email you a code to choose a new password.', button: 'Send the code' },
  password: { lead: 'Choose a new password. Your other devices will have to sign in again.', button: 'Save and sign in' },
  new: { button: 'Verify and continue' },
  device: { button: 'Continue' },
  app: { lead: 'Type the code your authenticator app shows.', button: 'Continue' },
  reset: { button: 'Continue' },
};
const EMPTY: Typed = { email: '', password: '', code: '' };

/** The Vivianne account form: sign in, create an account, or choose a new password. */
export function AccountForm({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const { engine } = useApp();
  const clerk = useClerk();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<Step>({ at: 'in' });
  const [typed, setTyped] = useState<Typed>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; good?: boolean } | null>(null);
  const password = useRef<TextInputInstance>(null);
  const name = step.at === 'code' ? step.for : step.at;
  const { lead, button } = WORDS[name] ?? WORDS.in!;

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setSaid(null);
    try {
      await work();
    } catch (error) {
      const { status } = error as { status?: number };
      setSaid({ text: error instanceof Refused ? error.message : status === undefined ? why(error) : status === 401 || status === 404 ? 'You are signed in, but the Vivianne service does not take the app yet. Try again after its next update.' : explain(error) });
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const go = () =>
    run(async () => {
      if (!clerk.loaded) throw new Refused('The sign-in service could not be reached. Check your connection and try again.');
      // One left over from a try that got no further would be refused as "already signed in".
      if (clerk.session) await clerk.signOut();
      const to = await next(step, typed, signIn, signUp);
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
    setTyped((was) => ({ ...EMPTY, email: was.email }));
  };
  const set = (part: Partial<Typed>) => setTyped((was) => ({ ...was, ...part }));
  const fresh = step.at === 'up' || step.at === 'password';

  return (
    <View style={{ gap: 12 }}>
      {(lead || step.at === 'code') && (
        <T tone="muted" style={{ textAlign: 'center' }}>
          {lead ?? `We sent a six-digit code to ${typed.email.trim()}.`}
        </T>
      )}
      {(step.at === 'in' || step.at === 'up' || step.at === 'forgot') && (
        <Field
          accessibilityLabel="Email"
          placeholder="Email"
          value={typed.email}
          onChangeText={(email) => set({ email })}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          returnKeyType={step.at === 'forgot' ? 'send' : 'next'}
          onSubmitEditing={() => (step.at === 'forgot' ? void go() : password.current?.focus())}
        />
      )}
      {(step.at === 'in' || fresh) && (
        <Field
          ref={password}
          key={fresh ? 'new' : 'old'}
          accessibilityLabel={fresh ? 'New password' : 'Password'}
          placeholder={fresh ? 'New password' : 'Password'}
          value={typed.password}
          onChangeText={(text) => set({ password: text })}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={fresh ? 'new-password' : 'current-password'}
          returnKeyType="go"
          onSubmitEditing={() => void go()}
        />
      )}
      {step.at === 'code' && (
        <Field
          accessibilityLabel="Six-digit code"
          placeholder="Six-digit code"
          value={typed.code}
          onChangeText={(code) => set({ code })}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          maxLength={7}
          onSubmitEditing={() => void go()}
        />
      )}
      {said && (
        <View accessibilityLiveRegion="polite">
          <T tone={said.good ? 'muted' : 'warning'} style={{ textAlign: 'center' }}>
            {said.text}
          </T>
        </View>
      )}
      <Button label={busy ? 'One moment…' : button} kind="primary" disabled={busy} onPress={() => void go()} />
      {step.at === 'in' && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Create account" disabled={busy} style={{ flex: 1 }} onPress={() => turn('up')} />
          <Button label="Forgot password" disabled={busy} style={{ flex: 1 }} onPress={() => turn('forgot')} />
        </View>
      )}
      {step.at === 'code' && step.for !== 'app' && <Button label="Send a new code" disabled={busy} onPress={() => void run(async () => {
        await again(step, signIn, signUp);
        setSaid({ text: 'A new code is on its way.', good: true });
      })} />}
      {step.at !== 'in' && <Button label={step.at === 'up' ? 'I have an account' : 'Back to sign in'} disabled={busy} onPress={() => turn('in')} />}
    </View>
  );
}
