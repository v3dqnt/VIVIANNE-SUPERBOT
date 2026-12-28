import { router } from 'expo-router';
import { type ComponentProps, type ReactNode, useEffect, useId, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  type PressableProps,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  useColorScheme,
  View,
} from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Icon, type IconName } from './Icon';
import { dark, light, type Palette } from './palette';

export const usePalette = (): Palette => (useColorScheme() === 'light' ? light : dark);

/** Each weight is its own family: Android does not pick a weight out of a custom one. */
export const FONTS = {
  'GeneralSans-Medium': require('../../assets/fonts/GeneralSans-Medium.otf'),
  'GeneralSans-Semibold': require('../../assets/fonts/GeneralSans-Semibold.otf'),
  'GeneralSans-Bold': require('../../assets/fonts/GeneralSans-Bold.otf'),
  'JetBrainsMono-Regular': require('../../assets/fonts/JetBrainsMono-Regular.ttf'),
  'JetBrainsMono-Bold': require('../../assets/fonts/JetBrainsMono-Bold.ttf'),
};

/** The type scale. Nothing else sets a size. */
export const TYPE = {
  title: { fontFamily: 'GeneralSans-Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  large: { fontFamily: 'GeneralSans-Bold', fontSize: 23, lineHeight: 30, letterSpacing: -0.2 },
  heading: { fontFamily: 'GeneralSans-Bold', fontSize: 20, lineHeight: 26 },
  minor: { fontFamily: 'GeneralSans-Bold', fontSize: 17, lineHeight: 24 },
  /** The name of a row: read easily, and quieter than a heading. */
  row: { fontFamily: 'GeneralSans-Semibold', fontSize: 16, lineHeight: 22 },
  body: { fontFamily: 'GeneralSans-Medium', fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: 'GeneralSans-Bold', fontSize: 16, lineHeight: 24 },
  small: { fontFamily: 'GeneralSans-Medium', fontSize: 14, lineHeight: 20 },
  label: { fontFamily: 'GeneralSans-Semibold', fontSize: 12, lineHeight: 16 },
  /** Its own file: a phone whose letters were changed has no `monospace`. */
  code: { fontFamily: 'JetBrainsMono-Regular', fontSize: 13, lineHeight: 20 },
} as const;

/** Lines stay readable on a tablet. */
export const COLUMN = { width: '100%', maxWidth: 680, alignSelf: 'center' } as const;

type Flag = 'reduceMotion' | 'screenReader';

export function useAccessibilityFlag(flag: Flag): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read =
      flag === 'reduceMotion' ? AccessibilityInfo.isReduceMotionEnabled : AccessibilityInfo.isScreenReaderEnabled;
    void read().then(setOn);
    const watch = AccessibilityInfo.addEventListener(
      flag === 'reduceMotion' ? 'reduceMotionChanged' : 'screenReaderChanged',
      setOn,
    );
    return () => watch.remove();
  }, [flag]);
  return on;
}

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const watch = [
      Keyboard.addListener('keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setOpen(false)),
    ];
    return () => watch.forEach((w) => w.remove());
  }, []);
  return open;
}

export type Tone = 'ink' | 'muted' | 'subtle' | 'danger' | 'warning' | 'success';
export type Hue = 'work' | 'watch' | 'time' | 'success' | 'warning' | 'danger';

/** An icon on a faint wash of its own colour, so what a row is can be told before it is read. */
export function Tile({ icon, hue }: { icon: IconName; hue?: Hue }) {
  const palette = usePalette();
  const color = hue ? palette[hue] : palette.muted;
  return (
    <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hue ? `${color}22` : palette.surface2 }}>
      <Icon name={icon} size={20} color={color} />
    </View>
  );
}

export function T({ tone = 'ink', type = 'body', style, ...rest }: TextProps & { tone?: Tone; /** `inherit`: words inside other words, as those are. */ type?: keyof typeof TYPE | 'inherit' }) {
  const palette = usePalette();
  const header = type === 'title' || type === 'heading';
  return <Text accessibilityRole={header ? 'header' : undefined} {...rest} style={type === 'inherit' ? style : [TYPE[type], { color: palette[tone] }, style]} />;
}

type Kind = 'primary' | 'secondary' | 'danger';

export function Button({
  label,
  kind = 'secondary',
  icon,
  disabled,
  style,
  children,
  ...rest
}: Omit<PressableProps, 'children' | 'style'> & { label: string; kind?: Kind; icon?: IconName; style?: { flex?: number }; children?: ReactNode }) {
  const palette = usePalette();
  const color = kind === 'primary' ? palette.canvas : kind === 'danger' ? palette.danger : palette.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        {
          minHeight: 52,
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderRadius: 16,
          flexDirection: 'row',
          gap: 8,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          backgroundColor: kind === 'primary' ? palette.ink : palette.surface3,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {children}
      {icon && <Icon name={icon} size={20} color={color} />}
      <Text style={[TYPE.strong, { lineHeight: 20, textAlign: 'center', flexShrink: 1, color }]}>{label}</Text>
    </Pressable>
  );
}

/** A round button that is only an icon, so its label is for screen readers. */
export function Round({
  label,
  icon,
  size = 48,
  turn,
  fill,
  color,
  ...rest
}: Omit<PressableProps, 'children' | 'style'> & { label: string; icon: IconName; size?: number; turn?: number; fill?: string; color?: string }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...rest}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: fill ?? palette.surface2,
        opacity: pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon name={icon} size={Math.round(size * 0.44)} color={color ?? palette.ink} turn={turn} />
    </Pressable>
  );
}

/** On: a light knob with a check, in a grey track. Off: a small knob in an outline. Neither depends on colour alone. */
function Knob({ on }: { on: boolean }) {
  const { track, knob, subtle } = usePalette();
  const still = useAccessibilityFlag('reduceMotion');
  const at = useDerivedValue(() => withTiming(on ? 1 : 0, { duration: still ? 0 : 180 }));
  const run = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(at.value, [0, 1], [`${track}00`, track]), borderColor: interpolateColor(at.value, [0, 1], [subtle, track]) }));
  const dot = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(at.value, [0, 1], [subtle, knob]), transform: [{ translateX: at.value * 20 }, { scale: 0.64 + at.value * 0.36 }] }));
  const mark = useAnimatedStyle(() => ({ opacity: at.value }));
  return (
    <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[{ width: 52, height: 32, borderRadius: 16, borderWidth: 2, justifyContent: 'center', paddingLeft: 2 }, run]}>
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, dot]}>
        <Animated.View style={mark}>
          <Icon name="check" size={16} color={track} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** The whole row is the switch: one large target, read once. */
export function Toggle({
  label,
  hint,
  explain,
  icon,
  hue,
  value,
  onChange,
}: {
  label: string;
  /** Read out, and shown only with `explain`. */
  hint: string;
  explain?: boolean;
  icon: IconName;
  hue?: Hue;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        minHeight: 64,
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: pressed ? palette.surface2 : 'transparent',
      })}
    >
      <Tile icon={icon} hue={hue} />
      <View style={{ flex: 1 }}>
        <T type="row">{label}</T>
        {explain && (
          <T type="small" tone="muted">
            {hint}
          </T>
        )}
      </View>
      <Knob on={value} />
    </Pressable>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.canvas }}>
      <View style={[COLUMN, { flex: 1 }]}>{children}</View>
    </SafeAreaView>
  );
}

/** Where a list goes under what stands above or below it: it fades out, instead of being cut. */
export function Fade({ to, height = 20 }: { to: 'up' | 'down'; height?: number }) {
  const { canvas } = usePalette();
  const id = useId();
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, height, zIndex: 1, ...(to === 'up' ? { top: 0 } : { bottom: 0 }) }}>
      <Svg width="100%" height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={canvas} stopOpacity={to === 'up' ? 1 : 0} />
            <Stop offset="1" stopColor={canvas} stopOpacity={to === 'up' ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The part of a screen that moves up for the keyboard. It measures itself inside the screen, which starts under the status bar. */
export function AboveKeyboard({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={useSafeAreaInsets().top} style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}

export function Title({ children }: { children: string }) {
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 6 }}>
      <T type="title">{children}</T>
    </View>
  );
}

/** One line of text the person types, on its own. */
export function Field({ style, ...rest }: TextInputProps & { ref?: ComponentProps<typeof TextInput>['ref'] }) {
  const palette = usePalette();
  return (
    <TextInput
      placeholderTextColor={palette.subtle}
      selectionColor={palette.muted}
      {...rest}
      style={[TYPE.body, { minHeight: 52, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: palette.recess, color: palette.ink }, style]}
    />
  );
}

/** A group of rows with a name. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={{ gap: 10 }}>
      <T type="small" tone="muted" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>
        {title}
      </T>
      <View style={{ backgroundColor: palette.surface1, borderRadius: 24, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/** A row that leads somewhere, or does one thing. */
export function Row({ title, detail, value, tone = 'muted', icon, hue, mark, end = 'next', label, onPress, action }: { title: string; /** What pressing it does, when the title does not say. */ label?: string; end?: IconName; detail?: string; /** What is chosen now, at its end. */ value?: string; tone?: Tone; icon?: IconName; hue?: Hue; mark?: ReactNode; onPress?: () => void; action?: ReactNode }) {
  const palette = usePalette();
  return (
    <Pressable
      accessible={!action}
      accessibilityLabel={label}
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: pressed ? palette.surface2 : 'transparent' })}
    >
      {mark ?? (icon && <Tile icon={icon} hue={hue} />)}
      <View style={{ flex: 1, gap: 2 }}>
        <T type="row" numberOfLines={3}>
          {title}
        </T>
        {!!detail && (
          <T type="small" tone={tone} numberOfLines={2}>
            {detail}
          </T>
        )}
      </View>
      {!!value && (
        <T type="small" tone="muted" numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </T>
      )}
      {action ?? (onPress && <Icon name={end} size={20} color={palette.subtle} />)}
    </Pressable>
  );
}

/** Something did not load: what, and the way out. */
export function Problem({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 12 }} accessibilityLiveRegion="polite">
      <T tone="muted">{what}</T>
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
}

export function ago(at: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

/** The top of a screen that was opened from another. */
export function Back({ title, children }: { title: string; /** What can be done here. */ children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 12 }}>
      <Round label="Back" icon="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <T type="heading" numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </T>
      {children}
    </View>
  );
}
