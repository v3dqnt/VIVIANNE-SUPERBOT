import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { usePalette } from '../ui/kit';

/** Android may also open the app here when Clerk's page comes back. The page that started it already has the answer. */
export default function SsoCallback() {
  const palette = usePalette();
  useEffect(() => router.dismissTo('/sign-in'), []);
  return <View style={{ flex: 1, backgroundColor: palette.canvas }} />;
}
