import type { Tabs } from 'expo-router';
import { type ComponentProps, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel } from './feel';
import { TYPE, useAccessibilityFlag, useKeyboardOpen, usePalette } from './kit';

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const HIGH = 64;
const EDGE = 5;

/** The four tabs, in a pill that stands free of the edges. A lighter one inside it slides to where one is. */
export function PillBar({ state, descriptors, emitter, navigateToTab }: Props) {
  const palette = usePalette();
  const still = useAccessibilityFlag('reduceMotion');
  const { bottom } = useSafeAreaInsets();
  const [wide, setWide] = useState(0);
  const each = Math.max(0, wide - EDGE * 2) / state.routes.length;
  const at = useDerivedValue(() => withTiming(state.index, { duration: still ? 0 : 240, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
  const here = useAnimatedStyle(() => ({ transform: [{ translateX: at.value * each }] }));
  if (useKeyboardOpen()) return null;
  return (
    // Some phones (Samsung's, with gestures) draw their gesture bar over the app and still say it takes no room.
    <View style={{ backgroundColor: palette.canvas, paddingHorizontal: 16, paddingTop: 2, paddingBottom: Platform.OS === 'android' ? Math.max(bottom, 24) : Math.max(bottom, 12) }}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setWide(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 440, height: HIGH, padding: EDGE, borderRadius: HIGH / 2, backgroundColor: palette.surface1 }}
      >
        <Animated.View style={[{ position: 'absolute', left: EDGE, top: EDGE, width: each, height: HIGH - EDGE * 2, borderRadius: HIGH / 2, backgroundColor: palette.surface3 }, here]} />
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key]!;
          const on = i === state.index;
          const color = on ? palette.ink : palette.subtle;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? options.title}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (on || event.defaultPrevented) return;
                feel('tap');
                navigateToTab(route.key);
              }}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.7 : 1 })}
            >
              <View>
                {options.tabBarIcon?.({ focused: on, color, size: 22 })}
                {!!options.tabBarBadge && (
                  <View style={{ position: 'absolute', top: -5, left: 13, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.warning }}>
                    <Text allowFontScaling={false} style={[TYPE.label, { color: palette.canvas }]}>
                      {options.tabBarBadge}
                    </Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[TYPE.label, { color }]}>
                {options.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
