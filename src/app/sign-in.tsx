import Constants, { ExecutionEnvironment } from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';

import type { SignInState } from '../logic/signIn';
import type { ShardState } from '../logic/shards';
import { CLERK_KEY } from '../phone/clerk';
import { AccountForm } from '../ui/AccountForm';
import { AboveKeyboard, Button, Round, Screen, T } from '../ui/kit';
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
  const [checking, setChecking] = useState(false);
  const { width, height } = useWindowDimensions();
  const subscribe = useCallback((run: () => void) => signIn?.subscribe(run) ?? (() => {}), [signIn]);
  const read = () => signIn?.state() ?? READY;
  const state = useSyncExternalStore(subscribe, read, read);
  // A finished or failed try is not shown again the next time this opens.
  useEffect(() => () => signIn?.reset(), [signIn]);

  const at = signedIn ? 'done' : state.at === 'done' ? 'ready' : state.at;
  const look = LOOK[at];
  const cannot = signedIn ? null : blocked(!!signIn);
  const busy = at === 'opening' || at === 'browser' || at === 'finishing';
  // Held sideways the shards stand beside the words, so nothing is cut off.
  const sideways = width > height && height < 560;
  const size = sideways ? Math.min(height * 0.55, 220) : Math.min(width * 0.62, Math.max(80, height - (CLERK_KEY && !signedIn ? 640 : 500)), 300);
  // To the tabs, not merely back: when a sign-in ends while reading, what is behind this page would only send here again.
  const leave = () => router.dismissTo('/settings');

  return (
    <Screen>
      <View style={{ alignItems: 'flex-end', padding: 12 }}>
        <Round label="Close" icon="close" onPress={leave} />
      </View>
      <AboveKeyboard>
      <ScrollView
        keyboardShouldPersistTaps="handled"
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
          <Shards state={checking ? 'thinking' : look.shards} size={size} />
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
            ) : CLERK_KEY && !cannot ? (
              <AccountForm onBusy={setChecking} />
            ) : (
              <Button label={busy ? 'Waiting…' : at === 'problem' ? 'Try again' : 'Continue in browser'} kind="primary" icon="user" disabled={busy || !!cannot} onPress={() => void signIn?.start()} />
            )}
            {/* While the browser is open a closed page is only noticed on coming back, so there is always a way out. */}
            {(signedIn || !CLERK_KEY || !!cannot) && <Button label={signedIn ? 'Done' : 'Not now'} onPress={leave} />}
          </View>
        </View>
      </ScrollView>
      </AboveKeyboard>
    </Screen>
  );
}
