import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plain, toolTitle } from '../../logic/approvals';
import type { ShardState } from '../../logic/shards';
import { Composer } from '../../ui/Composer';
import { Icon } from '../../ui/Icon';
import { AboveKeyboard, Round, SampleNote, Screen, T, useAccessibilityFlag, useKeyboardOpen, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { MessageRow } from '../../ui/MessageRow';
import { Shards } from '../../ui/Shards';
import { useApp } from '../../ui/state';

const BIG = 148;
const SMALL = 44;
const HEADER = 64;

/** The bot: its shards, and in words what they show. They tuck into the header when there is no room for them. */
function Presence() {
  const { chat, activity, approvals, client, newChat } = useApp();
  const mood = useSyncExternalStore(chat.subscribeMood, chat.mood, chat.mood);
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardOpen();
  const reduced = useAccessibilityFlag('reduceMotion');
  const tucked = keyboard || height < 640;
  const waiting = !!approvals.data?.length;

  // A job that has asked goes no further until it is answered, whatever its reply still says.
  const held = approvals.data?.some((a) => a.kind === 'job');
  const state: ShardState = held ? 'waiting' : mood !== 'resting' ? mood : waiting ? 'waiting' : 'resting';
  const working = activity.data?.items.find((item) => item.state === 'running')?.title;
  const doing =
    held ? 'Waiting for your answer'
    : mood === 'thinking' ? 'Thinking…'
    : mood === 'writing' ? 'Writing…'
    : waiting ? 'Waiting for your answer'
    : activity.data?.status.paused ? 'Paused'
    : (working ?? 'Resting');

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
            {activity.data?.status.name ?? 'Your bot'}
          </T>
          <T type="small" tone="muted" numberOfLines={1} accessibilityLiveRegion="polite">
            {doing}
          </T>
        </Animated.View>
        {client.live.has('chat') && (
          <View style={{ marginRight: 8 }}>
            <Round label="New conversation" icon="plus" onPress={newChat} />
          </View>
        )}
        <Round label="Call your bot" icon="phone" onPress={() => router.push('/call')} />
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

/** What is waiting for an answer. It only leads there: nothing is allowed from here. */
function Waiting() {
  const palette = usePalette();
  const open = useApp().approvals.data ?? [];
  const first = open[0];
  if (!first) return null;
  const more = open.length - 1;
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ paddingHorizontal: 12, paddingTop: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${open.length} waiting for your answer. Open.`}
        onPress={() => router.navigate('/approvals')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: 52,
          paddingHorizontal: 18,
          paddingVertical: 8,
          borderRadius: 18,
          backgroundColor: pressed ? palette.surface3 : palette.surface2,
        })}
      >
        <Icon name="inbox" size={20} color={palette.warning} />
        <View style={{ flex: 1 }}>
          <T type="strong" numberOfLines={1}>
            {first.kind === 'job' ? plain(first.ask.title) : `${toolTitle(first.tool).what}?`}
          </T>
          {more > 0 && (
            <T type="small" tone="muted">
              and {more} more to answer
            </T>
          )}
        </View>
        <Icon name="next" size={20} color={palette.subtle} />
      </Pressable>
    </Animated.View>
  );
}

export default function Chat() {
  const { chat, refresh } = useApp();
  useWhileOpen(refresh);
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
        <View style={{ alignItems: 'center', paddingHorizontal: 20, paddingVertical: 6 }}>
          <SampleNote area="chat" />
        </View>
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
          ListEmptyComponent={
            <T tone="muted" style={{ padding: 20, textAlign: 'center' }}>
              Tell it what to do. Attach what it needs.
            </T>
          }
        />
        <Waiting />
        <Composer />
      </AboveKeyboard>
    </Screen>
  );
}
