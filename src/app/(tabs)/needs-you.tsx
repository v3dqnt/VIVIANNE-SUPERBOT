import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { Over } from '../../core/waiting';
import { ago, Button, Round, Row, Screen, Section, T, Title } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { Shards } from '../../ui/Shards';
import { useApp, useOver } from '../../ui/state';

function Threads({ over, now, onProblem }: { over: Over[]; now: number; onProblem: (text: string) => void }) {
  const { bot } = useApp();
  return over.map((o) => (
    <Row
      key={o.thread}
      icon={o.failed ? 'failed' : o.fresh ? 'done' : 'chat'}
      title={o.title || 'A conversation'}
      detail={`${o.failed ? 'Did not work' : 'Finished'} on ${o.where}, ${ago(o.at, now)}`}
      tone={o.failed ? 'danger' : 'muted'}
      onPress={() => void bot.open(o.thread).then(() => router.navigate('/'), (e: unknown) => onProblem(e instanceof Error ? e.message : 'This conversation could not be opened.'))}
      action={<Round label={`Nothing more for: ${o.title}`} icon="check" fill="transparent" onPress={() => bot.done(o.thread)} />}
    />
  ));
}

/** Conversations in the cloud and on the person's computers that finished their turn and wait for the next words. */
export default function NeedsYou() {
  const { bot, person } = useApp();
  const over = useOver();
  const [now, setNow] = useState(Date.now);
  const [problem, setProblem] = useState('');
  const signedIn = !!person;
  useWhileOpen(
    useCallback(async () => {
      setNow(Date.now());
      if (signedIn) await bot.sync().then(() => setProblem(''), () => setProblem('Your account could not be reached. This is what was known before.'));
    }, [bot, signedIn]),
  );
  const [fresh, rest] = [over.filter((o) => o.fresh), over.filter((o) => !o.fresh)];
  return (
    <Screen>
      <Title>Needs you</Title>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 8 }}>
            {problem}
          </T>
        )}
        {!!fresh.length && (
          <Section title="Just finished">
            <Threads over={fresh} now={now} onProblem={setProblem} />
          </Section>
        )}
        {!!rest.length && (
          <Section title="Waiting for your next words">
            <Threads over={rest} now={now} onProblem={setProblem} />
          </Section>
        )}
        {!over.length && (
          <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 48 }}>
            <Shards state="resting" size={132} />
            <View style={{ height: 16 }} />
            <T type="heading">Nothing waits for you</T>
            <T tone="muted" style={{ textAlign: 'center' }}>
              {signedIn ? 'When work in the cloud or on your computer has finished its turn, it is here for your next words.' : 'Sign in, and work that finishes in the cloud or on your computer is here for your next words.'}
            </T>
            <View style={{ height: 8 }} />
            {!signedIn && <Button label="Sign in" kind="primary" onPress={() => router.push('/sign-in')} />}
          </Animated.View>
        )}
      </ScrollView>
    </Screen>
  );
}
