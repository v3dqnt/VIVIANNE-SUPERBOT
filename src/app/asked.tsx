import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Ask } from '../core/world';
import { isOpen, spokenAsk } from '../logic/asks';
import { Back, Round, Row, Screen, Section, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

/** What it asked others for them: what still waits, for their Send or for the answer, and what came back. */
export default function Asked() {
  const { bot } = useApp();
  const asks = useWorld((w) => w.asks);
  const [problem, setProblem] = useState('');
  const open = asks.filter(isOpen);
  const done = asks.filter((a) => !isOpen(a)).reverse();
  const go = (a: Ask) => {
    if (!a.thread) return;
    void bot.open(a.thread).then(
      () => router.navigate('/'),
      () => setProblem('That conversation is not on this phone any more.'),
    );
  };
  return (
    <Screen>
      <Back title="Questions and replies" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        {!!problem && (
          <T tone="warning" style={{ paddingHorizontal: 8 }} accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
        {!!open.length && (
          <Section title="Waiting">
            {open.map((a) => (
              <Row
                key={a.id}
                icon={a.sent ? 'clock' : 'send'}
                title={`${a.who}: ${a.question}`}
                detail={spokenAsk(a)}
                tone={a.sent ? 'muted' : 'warning'}
                onPress={a.thread ? () => go(a) : undefined}
                action={<Round label={`Stop waiting for ${a.who}`} icon="close" onPress={() => bot.stopKeeping(a.id)} />}
              />
            ))}
          </Section>
        )}
        {!!done.length && (
          <Section title="Done">
            {done.map((a) => (
              <Row
                key={a.id}
                icon={a.answered ? 'done' : 'failed'}
                title={`${a.who}: ${a.question}`}
                detail={spokenAsk(a)}
                tone={a.answered ? 'success' : 'muted'}
                action={<Round label={`Clear: ${a.who}, ${a.question}`} icon="close" onPress={() => bot.stopKeeping(a.id)} />}
              />
            ))}
          </Section>
        )}
        {!asks.length && (
          <View style={{ paddingHorizontal: 8, gap: 12 }}>
            <T type="heading">Nothing yet</T>
            <T tone="muted">It can find something out from someone for you. It writes the message, you check it and press Send, and it tells you what the answer says when it comes.</T>
            <T tone="muted">Try saying: Ask Priya on mail when the lease starts.</T>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
