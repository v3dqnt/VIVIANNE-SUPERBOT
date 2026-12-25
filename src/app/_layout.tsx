import { ClerkProvider } from '@clerk/expo';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { goOnInBackground } from '../phone/background';
import { CLERK_KEY, tokenCache } from '../phone/clerk';
import { type Carried, carried } from '../phone/notes';
import { FONTS, useAccessibilityFlag, usePalette } from '../ui/kit';
import { AppProvider, useApp } from '../ui/state';

void SplashScreen.preventAutoHideAsync().catch(() => {});

/** Without a key the app runs, and signing in goes through the browser. */
const Clerk = ({ children }: { children: ReactNode }) => (CLERK_KEY ? <ClerkProvider publishableKey={CLERK_KEY} tokenCache={tokenCache}>{children}</ClerkProvider> : children);

/** What runs while the app is open, and what a tapped notification leads to. */
function Alive() {
  const { engine, bot, ringing } = useApp();
  useEffect(() => void goOnInBackground().catch(() => {}), []);
  useEffect(() => {
    let stop = AppState.currentState === 'active' ? engine.awake() : null;
    const watch = AppState.addEventListener('change', (to) => {
      if (to === 'active') {
        stop ??= engine.awake();
        void engine.now().bot.connected().catch(() => {});
      } else if (to === 'background') {
        stop?.();
        stop = null;
      }
    });
    return () => {
      watch.remove();
      stop?.();
    };
  }, [engine]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (to: Carried | null) => {
      if (!to) return;
      if (to.call) return engine.ring(to);
      void engine.now().bot.open(to.thread).catch(() => {});
      router.navigate('/');
    };
    const first = Notifications.getLastNotificationResponse();
    if (first) {
      Notifications.clearLastNotificationResponse();
      open(carried(first.notification.request.content.data));
    }
    const watch = [
      Notifications.addNotificationResponseReceivedListener((r) => {
        Notifications.clearLastNotificationResponse();
        open(carried(r.notification.request.content.data));
      }),
      // It rings in the app itself when that is open.
      Notifications.addNotificationReceivedListener((n) => {
        const to = carried(n.request.content.data);
        if (to?.call && AppState.currentState === 'active') engine.ring(to);
      }),
    ];
    return () => watch.forEach((w) => w.remove());
  }, [engine, bot]);

  useEffect(() => {
    if (ringing) router.navigate('/call');
  }, [ringing]);
  return null;
}

export default function Root() {
  const palette = usePalette();
  const still = useAccessibilityFlag('reduceMotion');
  const [loaded, error] = useFonts(FONTS);
  // Without its font the app still opens, in the phone's own.
  const ready = loaded || !!error;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <Clerk>
      <AppProvider>
        <StatusBar style="auto" />
        <Alive />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.canvas } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="sign-in" options={{ animation: still ? 'none' : 'fade' }} />
          <Stack.Screen name="sso-callback" options={{ animation: 'none' }} />
          <Stack.Screen name="callback" options={{ animation: 'none' }} />
          <Stack.Screen name="model" options={{ animation: still ? 'none' : 'slide_from_bottom' }} />
          <Stack.Screen name="computer" />
          <Stack.Screen name="call" options={{ animation: still ? 'none' : 'fade' }} />
        </Stack>
      </AppProvider>
    </Clerk>
  );
}
