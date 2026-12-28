import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Chain, Reminder } from '../core/world';
import { resting, waitsFor } from '../logic/chains';
import { Back, Button, Row, Screen, Section, T } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

/** Done, now, or still to come. */
function stepIcon(chain: Chain, i: number) {
  if (resting(chain)) return 'next' as const;
  return i < chain.next ? ('done' as const) : i === chain.next ? ('clock' as const) : ('next' as const);
}

function One({ chain, reminders, now, onOpen }: { chain: Chain; reminders: Reminder[]; now: number; onOpen: (thread: string) => void }) {
  const { bot } = useApp();
  const [sure, setSure] = useState(false);
  const waits = waitsFor(chain, reminders, now);
  return (
    <Section title={`${chain.again ? 'Each time' : 'Once'} ${chain.when}`}>
      <Row icon={chain.waits?.kind === 'yes' ? 'alert' : 'clock'} title={waits} tone={chain.waits?.kind === 'yes' ? 'warning' : 'muted'} detail={chain.waits?.kind === 'yes' ? 'The card is in the conversation.' : undefined} label="Open its conversation" onPress={() => onOpen(chain.thread)} />
      {chain.steps.map((step, i) => (
        <Row key={i} icon={stepIcon(chain, i)} title={step} detail={`Step ${i + 1}`} />
      ))}
      <View style={{ padding: 16, flexDirection: 'row', gap: 10 }}>
        {sure ? (
          <>
            <Button label="Keep it" style={{ flex: 1 }} onPress={() => setSure(false)} />
            <Button label="Stop" kind="danger" icon="stop" style={{ flex: 1 }} onPress={() => bot.stopKeeping(chain.id)} />
          </>
        ) : (
          <Button label="Stop this chain…" icon="stop" style={{ flex: 1 }} onPress={() => setSure(true)} />
        )}
      </View>
      {sure && (
        <T type="small" tone="muted" style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
          What sets it off stops too, and no step of it runs again.
        </T>
      )}
    </Section>
  );
}

/** What they asked to happen one after another: what each waits for, its steps, and the way to stop it. */
export default function Chains() {
  const { bot } = useApp();
  const chains = useWorld((w) => w.chains);
  const reminders = useWorld((w) => w.reminders);
  const [now, setNow] = useState(Date.now);
  const [problem, setProblem] = useState('');
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  const open = (thread: string) =>
    void bot.open(thread).then(
      () => router.navigate('/'),
      () => setProblem('That conversation is not on this phone any more. The chain still runs.'),
    );
  return (
    <Screen>
      <Back title="Chains" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        {!!problem && (
          <T tone="warning" style={{ paddingHorizontal: 8 }} accessibilityLiveRegion="polite">
            {problem}
          </T>
        )}
        {chains.map((c) => (
          <One key={c.id} chain={c} reminders={reminders} now={now} onOpen={open} />
        ))}
        {!chains.length && (
          <View style={{ paddingHorizontal: 8, gap: 12 }}>
            <T type="heading">Nothing yet</T>
            <T tone="muted">A chain is a few steps that run one after another once something happens. Each step waits for the one before, and whatever acts on your apps still waits for your yes.</T>
            <T tone="muted">Try saying: When my salary comes in, remind me to pay rent, then an hour later ask me if it went.</T>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
