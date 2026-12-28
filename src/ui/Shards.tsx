import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { type SharedValue, useAnimatedProps, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { type ShardFrame, shardFrame, SHARDS, type ShardState, step, still } from '../logic/shards';
import { useAccessibilityFlag, usePalette } from './kit';

const Shape = Animated.createAnimatedComponent(Path);

/** 30 a second is enough for this movement, and half the work of 60. */
const FRAME = 0.032;
/** With nothing going on they come to rest, so an open app is not drawing all day. */
const REST_AFTER_MS = 12_000;

function Shard({ frame, index, ink }: { frame: SharedValue<ShardFrame>; index: number; ink: string }) {
  const props = useAnimatedProps(() => ({ d: frame.value.shapes[index] ?? '', fillOpacity: frame.value.light[index] ?? 0 }));
  return <Shape animatedProps={props} fill={ink} />;
}

/** The bot itself. It moves on the interface thread, only while its screen is in front, and holds still for reduced motion. */
export function Shards({ state, size, color }: { state: ShardState; size: number; color?: string }) {
  const { ink } = usePalette();
  const reduced = useAccessibilityFlag('reduceMotion');
  const focused = useIsFocused();
  const target = useSharedValue<ShardState>(state);
  const motion = useSharedValue(still(state));
  const owed = useSharedValue(0);

  const { setActive } = useFrameCallback(({ timeSincePreviousFrame }) => {
    owed.set(owed.get() + (timeSincePreviousFrame ?? 0) / 1000);
    if (owed.get() < FRAME) return;
    // A pause is not caught up with.
    motion.set(step(motion.get(), target.get(), Math.min(owed.get(), 0.066)));
    owed.set(0);
  }, false);

  useEffect(() => {
    target.set(state);
    if (reduced) motion.set(still(state));
    const moving = focused && !reduced;
    setActive(moving);
    if (!moving || state !== 'resting') return;
    const rest = setTimeout(() => setActive(false), REST_AFTER_MS);
    return () => clearTimeout(rest);
  }, [state, reduced, focused, target, motion, setActive]);

  const frame = useDerivedValue(() => shardFrame(motion.value));
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {SHARDS.map((_, i) => (
          <Shard key={i} frame={frame} index={i} ink={color ?? ink} />
        ))}
      </Svg>
    </View>
  );
}
