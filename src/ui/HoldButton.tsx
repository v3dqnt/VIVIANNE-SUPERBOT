import { useEffect, useState } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { feel } from './feel';
import { Button, useAccessibilityFlag, usePalette } from './kit';

const HOLD_MS = 900;
/** A tap this soon is the end of the double tap that opened the step, not an answer. */
const SETTLE_MS = 600;

/** A button that acts only when held, so no stray tap can. With a screen reader one press is already deliberate. */
export function HoldButton({ label, disabled, onHeld }: { label: string; disabled?: boolean; onHeld: () => void }) {
  const palette = usePalette();
  const pressOnce = useAccessibilityFlag('screenReader');
  const [shownAt] = useState(Date.now);
  const held = useSharedValue(0);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: held.value }] }));
  useEffect(() => () => cancelAnimation(held), [held]);

  function act() {
    if (Date.now() - shownAt < SETTLE_MS) return;
    feel('warn');
    onHeld();
  }

  return (
    <Button
      label={pressOnce ? `Yes, ${label}` : `Hold to ${label}`}
      kind="danger"
      disabled={disabled}
      style={{ flex: 1 }}
      delayLongPress={HOLD_MS}
      onPressIn={() => held.set(withTiming(1, { duration: HOLD_MS, easing: Easing.linear }))}
      onPressOut={() => held.set(withTiming(0, { duration: 180 }))}
      onLongPress={act}
      onPress={pressOnce ? act : undefined}
    >
      <Animated.View
        style={[
          { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: palette.danger, opacity: 0.25, transformOrigin: 'left' },
          fill,
        ]}
      />
    </Button>
  );
}
