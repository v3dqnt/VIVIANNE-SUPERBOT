import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { Chain, Reminder } from '../core/world';
import { resting, waitsFor } from '../logic/chains';
import { Back, Button, Field, Row, Screen, Section, T } from '../ui/kit';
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
  const [trigger, setTrigger] = useState('');
  const [steps, setSteps] = useState('');
  const [sending, setSending] = useState(false);
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  const open = (thread: string) =>
    void bot.open(thread).then(
      () => router.navigate('/'),
      () => setProblem('That conversation is not on this phone any more. The chain still runs.'),
    );
  const create = async () => {
    const when = trigger.trim();
    const plan = steps.split(/\r?\n/).map((line) => line.trim().replace(/^\d+[.)]\s*/, '')).filter(Boolean);
    if (!when || !plan.length || plan.length > 5 || plan.some((step) => step.length > 300)) {
      setProblem('Add a trigger and one to five steps, one per line and up to 300 characters each.');
      return;
    }
    setSending(true);
    setProblem('');
    try {
      const request = 'Set up a chain when ' + when + '. Run these steps in order: ' + plan.map((step, i) => (i + 1) + '. ' + step).join('; ') + '. Ask if the trigger or timing is unclear. Confirm only after the chain is saved.';
      await bot.send({ text: request });
      setTrigger('');
      setSteps('');
      router.navigate('/');
    } catch {
      setProblem('Could not send this chain request. Your draft is still here.');
    } finally {
      setSending(false);
    }
  };
  return (
    <Screen>
      <Back title="Chains" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Section title="Create a chain">
          <View style={{ padding: 20, gap: 12 }}>
            <T tone="muted">Choose an event or time, then list what should happen. The bot will set it up in chat and ask about missing details.</T>
            <Field accessibilityLabel="When this chain starts" placeholder="When should it start?" maxLength={200} value={trigger} onChangeText={setTrigger} />
            <Field accessibilityLabel="Chain steps" placeholder={'First step\nSecond step'} multiline maxLength={1500} style={{ minHeight: 112, textAlignVertical: 'top' }} value={steps} onChangeText={setSteps} />
            <T type="small" tone="muted">One step per line, up to five. Actions that change an app still need your approval.</T>
            <Button label={sending ? 'Sending…' : 'Set up in chat'} kind="primary" disabled={sending || !trigger.trim() || !steps.trim()} onPress={() => void create()} />
          </View>
        </Section>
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
            <T tone="muted">You can also describe a chain directly in chat.</T>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
