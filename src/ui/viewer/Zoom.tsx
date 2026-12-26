import { type ReactNode, useState } from 'react';
import { Modal, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Round, usePalette } from '../kit';

const MOST = 6;
const NEAR = 2.5;

/** What is in it can be brought closer with two fingers or two taps, and moved about then. */
export function Zoom({ children }: { children: (room: { width: number; height: number }) => ReactNode }) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const from = useSharedValue({ scale: 1, x: 0, y: 0, at: { x: 0, y: 0 } });
  const { width, height } = room;

  /** Nothing is moved further than its edge. */
  function put(to: number, left: number, top: number, slowly = false) {
    'worklet';
    const [w, h] = [((to - 1) * width) / 2, ((to - 1) * height) / 2];
    const values = [to, Math.max(-w, Math.min(w, left)), Math.max(-h, Math.min(h, top))] as const;
    [scale, x, y].forEach((v, i) => v.set(slowly ? withTiming(values[i]!, { duration: 200 }) : values[i]!));
  }
  const pinch = usePinchGesture({
    onActivate: (e) => {
      'worklet';
      from.set({ scale: scale.get(), x: x.get(), y: y.get(), at: { x: e.focalX - width / 2, y: e.focalY - height / 2 } });
    },
    onUpdate: (e) => {
      'worklet';
      const was = from.get();
      const to = Math.max(1, Math.min(MOST, was.scale * e.scale));
      const grown = to / was.scale;
      put(to, was.at.x - (was.at.x - was.x) * grown, was.at.y - (was.at.y - was.y) * grown);
    },
  });
  const pan = usePanGesture({
    maxPointers: 1,
    onUpdate: (e) => {
      'worklet';
      if (scale.get() > 1) put(scale.get(), x.get() + e.changeX, y.get() + e.changeY);
    },
  });
  const twice = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      'worklet';
      if (scale.get() > 1) put(1, 0, 0, true);
      else put(NEAR, (width / 2 - e.x) * (NEAR - 1), (height / 2 - e.y) * (NEAR - 1), true);
    },
  });
  const all = useSimultaneousGestures(pinch, pan, twice);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={all}>
        <View collapsable={false} style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setRoom({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
          <Animated.View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center' }, moved]}>{width > 0 && children(room)}</Animated.View>
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

/** One page over everything else. */
export function Closer({ onClose, children }: { onClose: () => void; children: (room: { width: number; height: number }) => ReactNode }) {
  const palette = usePalette();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: palette.canvas, paddingBottom: bottom }}>
        <Zoom>{children}</Zoom>
        <View style={{ position: 'absolute', top: top + 8, right: 12 }}>
          <Round label="Close" icon="close" fill={palette.surface3} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
