import { useIsFocused } from 'expo-router';
import { useEffect, useId } from 'react';
import { View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { COUNT, type ShardFrame, shardFrame, type ShardState, step, still } from '../logic/shards';
import { useAccessibilityFlag } from './kit';

const Facet = Animated.createAnimatedComponent(Path);
const FACES = Array.from({ length: COUNT * 2 }, (_, i) => i);

/** As the desktop app draws them: 30 a second is enough for this movement, and half the work of 60. */
const FRAME = 0.032;
/** With nothing going on the shards come to rest, so an open app is not drawing all day. */
const REST_AFTER_MS = 12_000;

function Face({ frame, index, metal }: { frame: SharedValue<ShardFrame>; index: number; metal: string }) {
  const props = useAnimatedProps(() => ({
    d: frame.value.faces[index] ?? '',
    fillOpacity: frame.value.light[index] ?? 0,
  }));
  return <Facet animatedProps={props} fill={`url(#${metal})`} stroke="#f2f4f7" strokeOpacity={0.28} strokeWidth={0.4} />;
}

/** The bot itself. It moves on the interface thread, only while its screen is in front, and holds still for reduced motion. */
export function Shards({ state, size }: { state: ShardState; size: number | string }) {
  const reduced = useAccessibilityFlag('reduceMotion');
  const focused = useIsFocused();
  const metal = `metal${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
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
  const body = useAnimatedProps(() => ({ d: frame.value.body }));

  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={metal} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffffff" />
            <Stop offset="0.45" stopColor="#dfe3ea" />
            <Stop offset="1" stopColor="#7d8592" />
          </LinearGradient>
        </Defs>
        <Facet animatedProps={body} fill="#1b1d22" />
        {FACES.map((i) => (
          <Face key={i} frame={frame} index={i} metal={metal} />
        ))}
      </Svg>
    </View>
  );
}
