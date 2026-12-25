import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import type { Callback } from '../logic/signIn';
import { usePalette } from '../ui/kit';
import { useApp } from '../ui/state';

const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : undefined);

/** Android opens the app here when the browser comes back (`vivianne://callback`). It hands the answer over and leaves. */
export default function CallbackScreen() {
  const palette = usePalette();
  const { signIn } = useApp();
  const { code, state, error } = useLocalSearchParams<Callback>();
  useEffect(() => {
    void signIn?.deliver({ code: one(code), state: one(state), error: one(error) });
    router.dismissTo('/sign-in');
  }, [signIn, code, state, error]);
  return <View style={{ flex: 1, backgroundColor: palette.canvas }} />;
}
