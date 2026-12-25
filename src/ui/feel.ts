import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const MADE = {
  tap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  done: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warn: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

/** A short touch back from the phone. Nothing depends on it. */
export function feel(what: keyof typeof MADE) {
  if (Platform.OS !== 'web') void MADE[what]().catch(() => {});
}
