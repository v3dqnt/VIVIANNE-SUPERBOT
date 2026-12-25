import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { ShardState } from '../../logic/shards';
import { Asks, AsksElsewhere } from '../../ui/Asks';
import { Composer } from '../../ui/Composer';
import { AboveKeyboard, Button, Round, Screen, T, useAccessibilityFlag, useKeyboardOpen } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { MessageRow } from '../../ui/MessageRow';
import { Shards } from '../../ui/Shards';
import { useApp, useAsks, useWorld } from '../../ui/state';

const BIG = 124;
const SMALL = 44;
const HEADER = 64;

/** The bot: its shards, and in words what they show. They tuck into the header when there is no room for them. */
function Presence() {
  const { chat, bot } = useApp();
  const { here, elsewhere } = useAsks();
  const works = useWorld((w) => w.works);
  const paused = useWorld((w) => w.paused);
  const mood = useSyncExternalStore(chat.subscribeMood, chat.mood, chat.mood);
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardOpen();
  const reduced = useAccessibilityFlag('reduceMotion');
  const tucked = keyboard || height < 640;

  // A job that has asked goes no further until it is answered, whatever its reply still says.
  const held = here.some((a) => a.kind === 'job');
  const asks = !!here.length || !!elsewhere.length;
  const working = works.find((w) => w.state === 'running');
  const state: ShardState = held ? 'waiting' : mood !== 'resting' ? mood : working ? 'running' : asks ? 'waiting' : 'resting';
  const doing =
    held ? 'Waiting for your answer'
    : mood === 'thinking' ? 'Thinking…'
    : mood === 'writing' ? 'Writing…'
    : working ? `Working: ${working.title}`
    : asks ? 'Has a question for you'
    : paused ? 'Paused'
    : '';

  const tuck = useSharedValue(tucked ? 1 : 0);
  useEffect(() => {
    tuck.set(withTiming(tucked ? 1 : 0, { duration: reduced ? 0 : 280, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
  }, [tucked, reduced, tuck]);
  const room = useAnimatedStyle(() => ({ height: HEADER + (1 - tuck.value) * (BIG + 8) }));
  const column = Math.min(width, 680);
  const place = useAnimatedStyle(() => {
    const away = 1 - tuck.value;
    const scale = (SMALL + (BIG - SMALL) * away) / BIG;
    const left = 16 + SMALL / 2 + (column / 2 - 16 - SMALL / 2) * away;
    const top = HEADER / 2 + (HEADER + BIG / 2 - HEADER / 2) * away;
    return { transform: [{ translateX: left - BIG / 2 }, { translateY: top - BIG / 2 }, { scale }] };
  });
  const words = useAnimatedStyle(() => ({ transform: [{ translateX: tuck.value * (SMALL + 12) }] }));

  return (
    <Animated.View style={room}>
      <View style={{ height: HEADER, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 16 }}>
        <Animated.View style={[{ flex: 1, marginRight: tucked ? SMALL + 12 : 0 }, words]}>
          <T type="heading" numberOfLines={1}>
            Superbot
          </T>
          {!!doing && (
            <T type="small" tone="muted" numberOfLines={1} accessibilityLiveRegion="polite">
              {doing}
            </T>
          )}
        </Animated.View>
        <View style={{ flexDirection: 'row' }}>
          <Round label="Conversations" icon="clock" fill="transparent" onPress={() => router.push('/conversations')} />
          <Round label="New conversation" icon="plus" fill="transparent" onPress={bot.newChat} />
        </View>
        <Round label="Call your bot" icon="phone" fill="transparent" onPress={() => router.push('/call')} />
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: BIG, height: BIG }, place]}>
        {/* The labelled button above does the same, so this one is not read out. */}
        <Pressable aria-hidden focusable={false} importantForAccessibility="no-hide-descendants" onPress={() => router.push('/call')}>
          <Shards state={state} size={BIG} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Before anything was said: what it can do, or what it still needs. */
function Welcome() {
  const { sarvam, models } = useApp();
  if (!sarvam && !models.direct) {
    return (
      <View style={{ padding: 24, gap: 16, maxWidth: 420, alignSelf: 'center' }}>
        <T style={{ textAlign: 'center' }}>Add your Sarvam key to start.</T>
        <Button label="Add your key" kind="primary" onPress={() => router.navigate('/settings')} />
      </View>
    );
  }
  return (
    <T type="heading" style={{ paddingHorizontal: 32, paddingVertical: 20, textAlign: 'center' }}>
      What’s on your mind?
    </T>
  );
}

export default function Chat() {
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
  const ids = useSyncExternalStore(chat.subscribeIds, chat.ids, chat.ids);
  const list = useRef<FlashListRef<string>>(null);
  // A growing reply changes no ids, so the list does not follow it by itself. Only the person scrolling back stops it.
  const follow = useRef(true);
  const lastOffset = useRef(0);
  useEffect(() => {
    follow.current = true;
  }, [ids]);
  const toEnd = () => {
    if (follow.current) void list.current?.scrollToEnd({ animated: false });
  };
  return (
    <Screen>
      <AboveKeyboard>
        <Presence />
        <FlashList
          ref={list}
          data={ids}
          keyExtractor={(id) => id}
          renderItem={({ item }) => <MessageRow store={chat} id={item} />}
          maintainVisibleContentPosition={{ startRenderingFromBottom: true }}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            const left = contentSize.height - contentOffset.y - layoutMeasurement.height;
            if (left < 80) follow.current = true;
            else if (contentOffset.y < lastOffset.current - 2) follow.current = false;
            lastOffset.current = contentOffset.y;
          }}
          scrollEventThrottle={16}
          onContentSizeChange={toEnd}
          onLayout={toEnd}
          contentContainerStyle={{ paddingBottom: 12 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Welcome />}
          ListFooterComponent={<Asks key={current} />}
        />
        <AsksElsewhere />
        {stale && (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <Button label="Sign in again" icon="user" kind="primary" onPress={() => router.push('/sign-in')} />
          </View>
        )}
        <Composer />
      </AboveKeyboard>
    </Screen>
  );
}
