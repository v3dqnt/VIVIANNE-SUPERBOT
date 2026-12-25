import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { FONTS, useAccessibilityFlag, usePalette } from '../ui/kit';
import { AppProvider } from '../ui/state';

void SplashScreen.preventAutoHideAsync().catch(() => {});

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
    <AppProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.canvas } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sign-in" options={{ animation: still ? 'none' : 'fade' }} />
        <Stack.Screen name="callback" options={{ animation: 'none' }} />
        <Stack.Screen name="model" options={{ animation: still ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="computer" />
        <Stack.Screen name="call" options={{ animation: still ? 'none' : 'fade' }} />
      </Stack>
    </AppProvider>
  );
}
