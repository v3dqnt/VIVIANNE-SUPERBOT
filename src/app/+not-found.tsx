import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Screen, T } from '../ui/kit';

export default function NotFound() {
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, gap: 16 }}>
        <T type="title">Nothing here</T>
        <T tone="muted">That link does not lead to a screen in this app.</T>
        <Button label="Open chat" kind="primary" onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}
