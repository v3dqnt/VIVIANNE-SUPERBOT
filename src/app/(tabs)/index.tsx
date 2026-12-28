import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { ShardState } from '../../logic/shards';
import { Asks, AsksElsewhere } from '../../ui/Asks';
import { Composer } from '../../ui/Composer';
import { Icon } from '../../ui/Icon';
import { AboveKeyboard, Button, Fade, Round, Screen, T, useAccessibilityFlag, useKeyboardOpen, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { MessageRow } from '../../ui/MessageRow';
import { Shards } from '../../ui/Shards';
import { useApp, useAsks, useWorld } from '../../ui/state';

const BIG = 148;
const SMALL = 40;
const HEADER = 68;
/** Above the shards when they are large, and below. */
const AIR = 56;

/**
 * Who one talks to: its shards, and in words what they show. They are large while nothing was said yet, and move into the
 * header with the first message. Its name leads to the other conversations.
 */
function Presence({ empty }: { empty: boolean }) {
  const palette = usePalette();
  const { chat } = useApp();
  const { here, elsewhere } = useAsks();
  const avatar = useWorld((w) => (w.keptBots.find((b) => b.thread && b.thread === w.current) ?? w.primeStyle)?.hue ?? 'work');
  const specialist = useWorld((w) => w.keptBots.find((b) => b.thread && b.thread === w.current)?.name ?? w.wearing?.name);
  const works = useWorld((w) => w.works);
  const paused = useWorld((w) => w.paused);
  const title = useWorld((w) => w.threads.find((t) => t.id === w.current)?.title);
  const activity = useSyncExternalStore(chat.subscribeMood, chat.activity, chat.activity);
  const mood = useSyncExternalStore(chat.subscribeMood, chat.mood, chat.mood);
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardOpen();
  const reduced = useAccessibilityFlag('reduceMotion');
  const tucked = !empty || keyboard || height < 640;

  // A job that has asked goes no further until it is answered, whatever its reply still says.
  const held = here.some((a) => a.kind === 'job');
  const asks = !!here.length || !!elsewhere.length;
  const working = works.find((w) => w.state === 'running');
  const state: ShardState = held ? 'waiting' : mood !== 'resting' ? mood : working ? 'running' : asks ? 'waiting' : 'resting';
  const doing =
    held ? 'Waiting for your answer'
    : activity ? activity
    : mood === 'thinking' ? 'Thinking…'
    : mood === 'writing' ? 'Writing…'
    : working ? `Working: ${working.title}`
    : asks ? 'Has a question for you'
    : paused ? 'Paused'
    : '';
  const under = doing || (empty ? '' : (title ?? ''));

  const tuck = useSharedValue(tucked ? 1 : 0);
  useEffect(() => {
    tuck.set(withTiming(tucked ? 1 : 0, { duration: reduced ? 0 : 280, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
  }, [tucked, reduced, tuck]);
  const room = useAnimatedStyle(() => ({ height: HEADER + (1 - tuck.value) * (AIR + BIG + 12) }));
  const column = Math.min(width, 680);
  const place = useAnimatedStyle(() => {
    const away = 1 - tuck.value;
    const scale = (SMALL + (BIG - SMALL) * away) / BIG;
    const left = 16 + SMALL / 2 + (column / 2 - 16 - SMALL / 2) * away;
    const top = HEADER / 2 + (HEADER / 2 + AIR + BIG / 2) * away;
    return { transform: [{ translateX: left - BIG / 2 }, { translateY: top - BIG / 2 }, { scale }] };
  });
  const words = useAnimatedStyle(() => ({ transform: [{ translateX: tuck.value * (SMALL + 12) }] }));

  return (
    <Animated.View style={[{ zIndex: 2 }, room]}>
      <View style={{ height: HEADER, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${specialist ?? 'Superbot'}${under ? `. ${under}` : ''}`}
          accessibilityHint="Opens Inbox"
          onPress={() => router.push('/conversations')}
          style={({ pressed }) => ({ flex: 1, minHeight: 52, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        >
          <Animated.View style={[{ paddingRight: tucked ? SMALL + 12 : 0 }, words]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T type="minor" numberOfLines={1} style={{ flexShrink: 1, fontFamily: specialist ? 'GeneralSans-Regular' : 'GeneralSans-Italic' }}>
                {specialist ?? 'SUPERBOT'}
              </T>
              <Icon name="down" size={16} color={palette.subtle} />
            </View>
            {!!under && (
              <T type="small" tone={held || (asks && under === doing) ? 'warning' : 'muted'} numberOfLines={1} accessibilityLiveRegion="polite" style={{ lineHeight: 18 }}>
                {under}
              </T>
            )}
          </Animated.View>
        </Pressable>
        <View style={{ flexDirection: 'row', borderRadius: 24, backgroundColor: palette.surface1 }}>
          <Round label="Edit bot DNA" icon="settings" fill="transparent" onPress={() => router.push('/bot-dna')} />
          <Round label="Call your bot" icon="phone" fill="transparent" onPress={() => router.push('/call')} />
        </View>
      </View>
      <Animated.View pointerEvents={tucked ? 'none' : 'auto'} style={[{ position: 'absolute', left: 0, top: 0, width: BIG, height: BIG }, place]}>
        {/* The labelled button above does the same, so this one is not read out. */}
        <Pressable aria-hidden focusable={false} importantForAccessibility="no-hide-descendants" onPress={() => router.push('/call')}>
          <Shards state={state} size={BIG} color={palette[avatar]} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Before anything was said: what it can do, or what it still needs. */
function Welcome() {
  const name = useWorld((w) => w.keptBots.find((b) => b.thread && b.thread === w.current)?.name);
  const team = useWorld((w) => w.keptBots.length);
  const { sarvam } = useApp();
  if (!sarvam) {
    return (
      <View style={{ padding: 24, gap: 16, maxWidth: 420, alignSelf: 'center' }}>
        <T style={{ textAlign: 'center' }}>Add your Sarvam key to start.</T>
        <Button label="Add your key" kind="primary" onPress={() => router.navigate('/settings')} />
      </View>
    );
  }
  return (
    <View style={{ paddingHorizontal: 28, paddingVertical: 20, gap: 8 }}>
      <T type="heading" style={{ textAlign: 'center' }}>{name ? 'Chat with ' + name : 'What can I help with?'}</T>
      <T tone="muted" style={{ textAlign: 'center' }}>{team ? 'Type @ to bring another bot into this chat.' : 'Tap SUPERBOT to open Inbox and create your first bot.'}</T>
    </View>
  );
}

export default function Chat() {
  const palette = usePalette();
  const { chat, refresh, engine, stale } = useApp();
  // While it is looked at, nothing said here is also sent as a notification.
  useFocusEffect(
    useCallback(() => {
      engine.setLooking(true);
      return () => engine.setLooking(false);
    }, [engine]),
  );
  useWhileOpen(refresh);
  const current = useWorld((w) => w.current);
  const proposal = useWorld((w) => w.promptDrafts?.find((d) => d.thread === w.current));
  const ids = useSyncExternalStore(chat.subscribeIds, chat.ids, chat.ids);
  const [away, setAway] = useState(false);
  const list = useRef<FlashListRef<string>>(null);
  // A growing reply changes no ids, so the list does not follow it by itself. Only the person scrolling back stops it.
  const follow = useRef(true);
  const lastOffset = useRef(0);
  const { reviewAt } = useLocalSearchParams<{ reviewAt?: string }>();
  useEffect(() => {
    if (!reviewAt) return;
    follow.current = true;
    const frame = requestAnimationFrame(() => void list.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [reviewAt]);
  useEffect(() => {
    follow.current = true;
  }, [ids]);
  const toEnd = () => {
    if (follow.current) void list.current?.scrollToEnd({ animated: false });
  };
  return (
    <Screen>
      <AboveKeyboard>
        <Presence empty={!ids.length} />
        <View style={{ flex: 1 }}>
          <Fade to="up" />
        <FlashList
          ref={list}
          data={ids}
          keyExtractor={(id) => id}
          renderItem={({ item }) => <MessageRow store={chat} id={item} />}
          maintainVisibleContentPosition={{ startRenderingFromBottom: true }}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            const left = contentSize.height - contentOffset.y - layoutMeasurement.height;
            setAway(left > 480);
            if (left < 80) follow.current = true;
            else if (contentOffset.y < lastOffset.current - 2) follow.current = false;
            lastOffset.current = contentOffset.y;
          }}
          scrollEventThrottle={16}
          onContentSizeChange={toEnd}
          onLayout={toEnd}
          contentContainerStyle={{ paddingBottom: 20 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Welcome />}
          ListFooterComponent={<Asks key={current} />}
        />
          <Fade to="down" />
          {away && (
            <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)} style={{ position: 'absolute', bottom: 12, alignSelf: 'center', zIndex: 2 }}>
              <Round
                label="To the newest message"
                icon="down"
                size={44}
                hitSlop={4}
                fill={palette.surface3}
                onPress={() => {
                  follow.current = true;
                  void list.current?.scrollToEnd({ animated: true });
                }}
              />
            </Animated.View>
          )}
        </View>
        <AsksElsewhere />
        {stale && (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <Button label="Sign in again" icon="user" kind="primary" onPress={() => router.push('/sign-in')} />
          </View>
        )}
        {proposal && <Button label="Review proposed prompt" onPress={() => router.push({ pathname: '/bot-dna', params: { target: proposal.target, review: 'yes' } })} />}
        <Composer />
      </AboveKeyboard>
    </Screen>
  );
}
