import { router } from 'expo-router';
import { useEffect, useReducer, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, ZoomIn } from 'react-native-reanimated';

import { type Call, idle, mayRing, next, WAIT_MS } from '../logic/call';
import type { ShardState } from '../logic/shards';
import { length } from '../logic/when';
import { feel } from '../ui/feel';
import { Button, Round, Screen, T, usePalette } from '../ui/kit';
import { Shards } from '../ui/Shards';
import { useApp } from '../ui/state';

/** `writing` is left out on purpose: it would look like the bot speaking, and no audio is connected. */
const SHARDS: Record<Call['at'], ShardState> = {
  idle: 'resting',
  incoming: 'waiting',
  outgoing: 'running',
  connecting: 'running',
  active: 'thinking',
  ended: 'resting',
};

function Clock() {
  const [from] = useState(Date.now);
  const [now, setNow] = useState(from);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);
  return (
    <T type="strong" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
      {length(now - from)}
    </T>
  );
}

export default function CallScreen() {
  const { settings, activity } = useApp();
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  const [call, on] = useReducer(next, idle);
  // Until the bot's state is known it may not ring.
  const paused = activity.data?.status.paused ?? true;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (call.at === 'incoming' || call.at === 'outgoing' || call.at === 'connecting') {
      timers.push(setTimeout(() => on('timeout'), WAIT_MS));
    }
    // Stand-ins for the other side until there is one.
    if (call.at === 'outgoing') timers.push(setTimeout(() => on('answer'), 2000));
    if (call.at === 'connecting') timers.push(setTimeout(() => on('connected'), 1000));
    return () => timers.forEach(clearTimeout);
  }, [call.at]);

  const canRing = mayRing(settings.botCalls, paused, new Date());
  const said = {
    idle: 'Not in a call',
    incoming: 'Your bot is calling',
    outgoing: 'Calling your bot…',
    connecting: 'Connecting…',
    active: 'In a call (preview)',
    ended: call.at === 'ended' ? `Call ended: ${call.why}` : '',
  }[call.at];

  const free = call.at === 'idle' || call.at === 'ended';
  const size = Math.min(width * 0.82, height * 0.42, Math.max(96, height - 440), 420);
  return (
    <Screen>
      <View style={{ alignItems: 'flex-end', padding: 12 }}>
        <Round label="Close" icon="close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingHorizontal: 24 }}
      >
        <Animated.View entering={ZoomIn.duration(420).easing(Easing.bezier(0.23, 1, 0.32, 1).factory())}>
          <Shards state={SHARDS[call.at]} size={size} />
        </Animated.View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T type="title" style={{ textAlign: 'center' }} accessibilityLiveRegion="assertive">
            {said}
          </T>
          {call.at === 'active' && <Clock />}
          <T type="small" tone="warning" style={{ textAlign: 'center' }}>
            Calls are a preview. No audio is connected, and the microphone stays closed.
          </T>
        </View>
      </ScrollView>
      <Animated.View key={free ? 'free' : call.at === 'incoming' ? 'ringing' : 'busy'} entering={FadeIn.duration(180)} style={{ minHeight: 176, justifyContent: 'center', padding: 24, gap: 12 }}>
        {free && (
          <>
            <Button
              label="Call your bot"
              icon="phone"
              kind="primary"
              onPress={() => {
                feel('tap');
                on('dial');
              }}
            />
            <Button label="Try an incoming call" disabled={!canRing} onPress={() => on('ring')} />
            {!canRing && (
              <T type="small" tone="muted" style={{ textAlign: 'center' }}>
                {!settings.botCalls
                  ? 'To let it call you, turn on "Let the bot call me" in Settings.'
                  : paused
                    ? 'It cannot call you while it is paused.'
                    : 'It never calls between 22:00 and 08:00.'}
              </T>
            )}
          </>
        )}
        {!free && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 72 }}>
            <Round
              label={call.at === 'incoming' ? 'Decline' : 'Hang up'}
              icon="phone"
              turn={135}
              size={76}
              fill={palette.danger}
              color={palette.canvas}
              onPress={() => on(call.at === 'incoming' ? 'decline' : 'hangup')}
            />
            {call.at === 'incoming' && (
              <Round label="Answer" icon="phone" size={76} fill={palette.success} color={palette.canvas} onPress={() => on('answer')} />
            )}
          </View>
        )}
      </Animated.View>
    </Screen>
  );
}
