import { useAuth } from '@clerk/expo';
import { useSSO } from '@clerk/expo/experimental';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';

import { explain, type SignInState } from '../logic/signIn';
import type { ShardState } from '../logic/shards';
import { CLERK_KEY } from '../phone/clerk';
import { Button, Field, Round, Screen, T } from '../ui/kit';
import { Shards } from '../ui/Shards';
import { useApp } from '../ui/state';

const READY: SignInState = { at: 'ready' };

const LOOK: Record<SignInState['at'], { title: string; words: string; shards: ShardState }> = {
  ready: {
    title: 'One memory, every device',
    words: 'Use your Vivianne account. What you tell me, our conversations and your computers are then shared between your devices.',
    shards: 'resting',
  },
  opening: { title: 'Opening your browser', words: 'One moment.', shards: 'thinking' },
  browser: { title: 'Finish in your browser', words: 'You come back here by yourself when it is done.', shards: 'waiting' },
  finishing: { title: 'Signing you in', words: 'Checking with the service.', shards: 'thinking' },
  done: { title: 'You are signed in', words: 'Your conversations and memory are coming in now.', shards: 'resting' },
  problem: { title: 'Not signed in', words: '', shards: 'resting' },
};

const failed = (error: unknown): string => {
  const { errors, message } = (error ?? {}) as { errors?: { longMessage?: string; message?: string }[]; message?: string };
  return errors?.[0]?.longMessage ?? errors?.[0]?.message ?? message ?? 'The sign-in did not finish. Try again.';
};

/** Clerk's own sign-in, inside the app. The provider's page opens over it and closes by itself. */
function InApp({ onState }: { onState: (state: SignInState) => void }) {
  const { engine } = useApp();
  const { startSSOFlow } = useSSO();
  const { signOut, isSignedIn } = useAuth();
  const [busy, setBusy] = useState(false);
  async function go(strategy: 'oauth_google' | 'oauth_github') {
    setBusy(true);
    onState({ at: 'browser' });
    try {
      // One left over from a try that got no further would be refused as "already signed in".
      if (isSignedIn) await signOut();
      const { createdSessionId, authSessionResult } = await startSSOFlow({ strategy });
      if (!createdSessionId) {
        return onState({ at: 'problem', text: authSessionResult?.type === 'success' ? 'This account needs one more step. Finish it on the Vivianne website, then try again.' : 'The sign-in was not finished.' });
      }
      onState({ at: 'finishing' });
      await engine.signedInWithClerk();
      onState({ at: 'done' });
    } catch (error) {
      const { status } = error as { status?: number };
      onState({ at: 'problem', text: status === 404 ? 'The service does not take sign-ins from inside the app yet. Use your browser below.' : status === undefined ? failed(error) : explain(error) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button label="Continue with Google" kind="primary" disabled={busy} onPress={() => void go('oauth_google')} />
      <Button label="Continue with GitHub" kind="primary" disabled={busy} onPress={() => void go('oauth_github')} />
    </>
  );
}

/** Test builds only: a token of a service on the developer's machine. */
function WithToken() {
  const { engine } = useApp();
  const [token, setToken] = useState('');
  return <Field accessibilityLabel="Test token" placeholder="Test token" secureTextEntry autoCapitalize="none" value={token} onChangeText={setToken} onSubmitEditing={() => void engine.signedIn(token.trim()).catch(() => setToken(''))} />;
}

/** Why this copy of the app cannot sign in at all, if it cannot. */
function blocked(hasService: boolean): string | null {
  if (!hasService) return 'This copy of the app has no service address, so there is nothing to sign in to.';
  if (Platform.OS === 'web') return 'This is the preview in a browser. Signing in works in the Android app.';
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return 'Expo Go cannot be opened again by the sign-in page. Install the app itself to sign in.';
  }
  return null;
}

export default function SignIn() {
  const { signIn, person, stale } = useApp();
  const signedIn = !!person && !stale;
  const [inApp, setInApp] = useState<SignInState>(READY);
  const { width, height } = useWindowDimensions();
  const subscribe = useCallback((run: () => void) => signIn?.subscribe(run) ?? (() => {}), [signIn]);
  const read = () => signIn?.state() ?? READY;
  const outside = useSyncExternalStore(subscribe, read, read);
  const state = outside.at === 'ready' ? inApp : outside;
  // A finished or failed try is not shown again the next time this opens.
  useEffect(() => () => signIn?.reset(), [signIn]);

  const at = signedIn ? 'done' : state.at === 'done' ? 'ready' : state.at;
  const look = LOOK[at];
  const cannot = signedIn ? null : blocked(!!signIn);
  const busy = at === 'opening' || at === 'browser' || at === 'finishing';
  // Held sideways the shards stand beside the words, so nothing is cut off.
  const sideways = width > height && height < 560;
  const size = sideways ? Math.min(height * 0.55, 220) : Math.min(width * 0.62, Math.max(80, height - 500), 300);
  // To the tabs, not merely back: when a sign-in ends while reading, what is behind this page would only send here again.
  const leave = () => router.dismissTo('/settings');

  return (
    <Screen>
      <View style={{ alignItems: 'flex-end', padding: 12 }}>
        <Round label="Close" icon="close" onPress={leave} />
      </View>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          flexDirection: sideways ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 28,
          paddingHorizontal: 24,
          paddingBottom: 28,
        }}
      >
        <View style={sideways ? undefined : { flexGrow: 1, justifyContent: 'center' }}>
          <Shards state={look.shards} size={size} />
        </View>
        <View style={{ gap: 28, width: '100%', maxWidth: 420, flexShrink: 1 }}>
          <View style={{ gap: 10 }} accessibilityLiveRegion="polite">
            <T type="title" style={{ textAlign: 'center' }}>
              {look.title}
            </T>
            <T tone={state.at === 'problem' && !signedIn ? 'warning' : 'muted'} style={{ textAlign: 'center' }}>
              {state.at === 'problem' && !signedIn ? state.text : look.words}
            </T>
          </View>
          <View style={{ gap: 12 }}>
            {cannot && (
              <T type="small" tone="warning" style={{ textAlign: 'center' }}>
                {cannot}
              </T>
            )}
            {signedIn ? (
              <Button label="See your conversations" kind="primary" icon="chat" onPress={() => router.replace('/conversations')} />
            ) : (
              <>
              {CLERK_KEY && !cannot && <InApp onState={setInApp} />}
              <Button
                label={busy ? 'Waiting…' : CLERK_KEY ? 'Use my browser instead' : at === 'problem' ? 'Try again' : 'Continue in browser'}
                kind={CLERK_KEY ? 'secondary' : 'primary'}
                icon="user"
                disabled={busy || !!cannot}
                onPress={() => {
                  setInApp(READY);
                  void signIn?.start();
                }}
              />
              {__DEV__ && <WithToken />}
              </>
            )}
            {/* While the browser is open a closed page is only noticed on coming back, so there is always a way out. */}
            <Button label={signedIn ? 'Done' : 'Not now'} onPress={leave} />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
