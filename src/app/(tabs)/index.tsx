import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { plain, toolTitle } from '../../logic/approvals';
import type { ShardState } from '../../logic/shards';
import { Composer } from '../../ui/Composer';
import { Icon } from '../../ui/Icon';
import { AboveKeyboard, Button, Round, Screen, T, useAccessibilityFlag, useKeyboardOpen, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { MessageRow } from '../../ui/MessageRow';
import { Shards } from '../../ui/Shards';
import { useApp, useNeeds, useWorld } from '../../ui/state';

const BIG = 148;
const SMALL = 44;
const HEADER = 64;

/** The bot: its shards, and in words what they show. They tuck into the header when there is no room for them. */
function Presence() {
  const { chat, bot } = useApp();
  const needs = useNeeds();
  const works = useWorld((w) => w.works);
  const paused = useWorld((w) => w.paused);
  const mood = useSyncExternalStore(chat.subscribeMood, chat.mood, chat.mood);
  const { width, height } = useWindowDimensions();
  const keyboard = useKeyboardOpen();
  const reduced = useAccessibilityFlag('reduceMotion');
  const tucked = keyboard || height < 640;

  // A job that has asked goes no further until it is answered, whatever its reply still says.
  const held = !!needs.jobs.length;
  const working = works.find((w) => w.state === 'running');
  const state: ShardState = held ? 'waiting' : mood !== 'resting' ? mood : working ? 'running' : needs.count ? 'waiting' : 'resting';
  const doing =
    held ? 'Waiting for your answer'
    : mood === 'thinking' ? 'Thinking…'
    : mood === 'writing' ? 'Writing…'
    : working ? `Working: ${working.title}`
    : needs.count ? 'Has something for you'
    : paused ? 'Paused'
    : 'Here when you need me';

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
          <T type="small" tone="muted" numberOfLines={1} accessibilityLiveRegion="polite">
            {doing}
          </T>
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: 8, marginRight: 8 }}>
          <Round label="Conversations" icon="clock" onPress={() => router.push('/conversations')} />
          <Round label="New conversation" icon="plus" onPress={bot.newChat} />
        </View>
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

/** What waits for the person. It only leads there: nothing is allowed from here. */
function Waiting() {
  const palette = usePalette();
  const { finished, questions, calls, jobs, count } = useNeeds();
  const here = useWorld((w) => w.current);
  // What was asked in this conversation can be read in it already.
  const question = questions.find((q) => q.thread !== here || q.kind === 'connect');
  const first =
    jobs[0] ? plain(jobs[0].ask.title)
    : calls[0] ? `${toolTitle(calls[0].tool).what}?`
    : question ? plain(question.text)
    : finished[0] ? `${finished[0].state === 'done' ? 'Finished' : 'Did not work'}: ${plain(finished[0].title)}`
    : null;
  if (!first) return null;
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ paddingHorizontal: 12, paddingTop: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${first}. ${count} waiting for you. Open.`}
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
            {first}
          </T>
          {count > 1 && (
            <T type="small" tone="muted">
              and {count - 1} more
            </T>
          )}
        </View>
        <Icon name="next" size={20} color={palette.subtle} />
      </Pressable>
    </Animated.View>
  );
}

/** Before anything was said: what it can do, or what it still needs. */
function Welcome() {
  const { sarvam, person, models } = useApp();
  if (!sarvam && !models.direct) {
    return (
      <View style={{ padding: 24, gap: 16, maxWidth: 420, alignSelf: 'center' }}>
        <T style={{ textAlign: 'center' }}>I think, hear and speak with Sarvam. Add your Sarvam key and we can start.</T>
        <Button label="Add your key" kind="primary" onPress={() => router.navigate('/settings')} />
      </View>
    );
  }
  return (
    <T tone="muted" style={{ paddingHorizontal: 32, paddingVertical: 20, textAlign: 'center' }}>
      {person ? 'Tell me what is on your mind. I remember it, keep an eye on it, and hand the coding to your computer.' : 'Tell me what is on your mind. Sign in under Settings and I remember it on every device.'}
    </T>
  );
}

export default function Chat() {
  const { chat, refresh, engine } = useApp();
  // While it is looked at, nothing said here is also sent as a notification.
  useFocusEffect(
    useCallback(() => {
      engine.setLooking(true);
      return () => engine.setLooking(false);
    }, [engine]),
  );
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
        />
        <Waiting />
        <Composer />
      </AboveKeyboard>
    </Screen>
  );
}
