import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { Over } from '../../core/waiting';
import { ago, Button, Round, Row, Screen, Section, T, Title } from '../../ui/kit';
import { Shards } from '../../ui/Shards';
import { usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { useApp, useNeeds, useWorld } from '../../ui/state';

function Threads({ over, now, onProblem }: { over: Over[]; now: number; onProblem: (text: string) => void }) {
  const { bot } = useApp();
  return over.map((o) => (
    <Row
      key={o.thread}
      icon={o.failed ? 'failed' : o.fresh ? 'done' : 'chat'}
      hue={o.failed ? 'danger' : o.fresh ? 'success' : undefined}
      title={o.title || 'A conversation'}
      detail={`${o.failed ? 'Did not work' : 'Finished'}, ${o.where}, ${ago(o.at, now)}`}
      tone={o.failed ? 'danger' : 'muted'}
      onPress={() => void bot.open(o.thread).then(() => router.navigate('/'), (e: unknown) => onProblem(e instanceof Error ? e.message : 'This conversation could not be opened.'))}
      action={<Round label={`Nothing more for: ${o.title}`} icon="check" fill="transparent" onPress={() => bot.done(o.thread)} />}
    />
  ));
}

/** Conversations in the cloud and on the person's computers that finished their turn and wait for the next words. */
export default function NeedsYou() {
  const { bot, person, stale, refresh } = useApp();
  const { active, over } = useNeeds();
  const team = useWorld((w) => w.keptBots);
  const primeHue = useWorld((w) => w.primeStyle?.hue);
  const palette = usePalette();
  const [now, setNow] = useState(Date.now);
  const [problem, setProblem] = useState('');
  const signedIn = !!person && !stale;
  useWhileOpen(
    useCallback(async () => {
      setNow(Date.now());
      if (signedIn) await Promise.all([bot.sync(), refresh()]).then(() => setProblem(''), () => setProblem('Your account could not be reached.'));
    }, [bot, signedIn, refresh]),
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
        {stale && <Button label="Sign in again" icon="user" kind="primary" onPress={() => router.push('/sign-in')} />}
        {[false, true].map((question) => {
          const rows = active.filter((p) => p.question === question);
          return rows.length ? (
            <Section key={String(question)} title={question ? 'Questions' : 'For review'}>
              {rows.map((p) => {
                const owner = team.find((b) => b.thread && b.thread === p.thread);
                return <Row key={p.key} title={p.text} detail={owner?.name ?? 'Prime'}
                  mark={<Shards size={36} state="resting" color={palette[(owner ? owner.hue : primeHue) ?? 'work']} />}
                  onPress={async () => {
                    try {
                      if (p.thread) await bot.open(p.thread);
                      router.navigate({ pathname: '/', params: { reviewAt: String(Date.now()) } });
                    } catch { setProblem('Could not open this chat. Try again.'); }
                  }} />;
              })}
            </Section>
          ) : null;
        })}
        {!!fresh.length && (
          <Section title="Finished">
            <Threads over={fresh} now={now} onProblem={setProblem} />
          </Section>
        )}
        {!!rest.length && (
          <Section title="Waiting">
            <Threads over={rest} now={now} onProblem={setProblem} />
          </Section>
        )}
        {!active.length && !over.length && !problem && (
          <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 48 }}>
            <T type="heading">All caught up</T>
            <View style={{ height: 8 }} />
            {!person && <Button label="Sign in" kind="primary" onPress={() => router.push('/sign-in')} />}
          </Animated.View>
        )}
      </ScrollView>
    </Screen>
  );
}
