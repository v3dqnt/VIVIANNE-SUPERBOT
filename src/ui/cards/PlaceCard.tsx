import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { plain } from '../../logic/approvals';
import { feel } from '../feel';
import { Icon } from '../Icon';
import { Button, T, usePalette } from '../kit';

/** Where work could go: a project, and one of its conversations or a new one. */
export type Spot = { project: string; name: string; thread: string | null; title: string | null };

/** The computer could not tell which project was meant, so nothing was started. One tap sends it on, as it was picked. */
export function PlaceCard({ title, spots, onPick, onNotNow }: { title: string; spots: Spot[]; onPick: (spot: Spot) => Promise<void>; onNotNow: () => void }) {
  const palette = usePalette();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  async function pick(spot: Spot) {
    if (sending) return;
    setSending(true);
    setProblem('');
    try {
      await onPick(spot);
      feel('done');
    } catch (error) {
      setSending(false);
      setProblem(error instanceof Error ? error.message : 'It was not started. Try again.');
    }
  }
  return (
    <Animated.View exiting={FadeOut.duration(180)} layout={LinearTransition.duration(240)} style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 16, gap: 14 }}>
      <View style={{ gap: 4 }}>
        <T type="heading">Where does this belong?</T>
        <T type="small" tone="muted">
          {plain(title)}
        </T>
      </View>
      <View style={{ gap: 8 }}>
        {spots.map((spot) => (
          <Pressable
            key={`${spot.project}/${spot.thread ?? ''}`}
            accessibilityRole="button"
            accessibilityLabel={`${spot.name}, ${spot.title ?? 'a new thread'}`}
            disabled={sending}
            onPress={() => void pick(spot)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: palette.recess, opacity: sending ? 0.5 : pressed ? 0.7 : 1 })}
          >
            <View style={{ flex: 1 }}>
              <T type="strong" numberOfLines={1}>
                {plain(spot.name)}
              </T>
              <T type="small" tone="muted" numberOfLines={1}>
                {spot.title ? plain(spot.title) : 'New thread'}
              </T>
            </View>
            <Icon name="next" size={18} color={palette.subtle} />
          </Pressable>
        ))}
      </View>
      {!!problem && (
        <T type="small" tone="warning" accessibilityLiveRegion="assertive">
          {problem}
        </T>
      )}
      {sending ? (
        <T tone="muted" accessibilityLiveRegion="polite">
          Starting…
        </T>
      ) : (
        <View style={{ flexDirection: 'row' }}>
          <Button label="Not now" style={{ flex: 1 }} onPress={onNotNow} />
        </View>
      )}
    </Animated.View>
  );
}
