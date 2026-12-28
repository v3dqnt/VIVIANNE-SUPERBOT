import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ago, Back, Round, Row, Screen, Section, T } from '../ui/kit';
import { ME, net, type Owed, shownLine } from '../logic/owes';
import { useApp, useWorld } from '../ui/state';

/** How long something paid back stays here, to be opened again if it was a mistake. */
const LATELY_MS = 7 * 86_400_000;

/** Who owes whom, from what they said and what was read in their chats: what is left, what to check, and what was paid back. */
export default function Owes() {
  const { bot, apps } = useApp();
  const owes = useWorld((w) => w.owes);
  const [problem, setProblem] = useState('');
  const [now] = useState(Date.now);
  const open = useMemo(() => owes.filter((o) => !o.settled && !o.check), [owes]);
  const checks = useMemo(() => owes.filter((o) => !o.settled && o.check), [owes]);
  const paid = useMemo(() => owes.filter((o) => o.settled && now - o.settled < LATELY_MS).reverse(), [owes, now]);
  const left = useMemo(() => net(open), [open]);

  const act = (id: string, how: Parameters<typeof bot.owing>[1]) => setProblem(bot.owing(id, how) ? '' : 'That one changed meanwhile. Look again.');
  const remind = (who: string) => {
    try {
      bot.remindOwed(who);
      router.dismissTo('/');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'It could not be started. Try again.');
    }
  };
  const goTo = (o: Owed) => void bot.open(o.thread).then(() => router.dismissTo('/'), () => setProblem('That conversation is not on this phone any more.'));

  return (
    <Screen>
      <Back title="Who owes what" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        {!!problem && (
          <T type="small" tone="warning" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 8 }}>
            {problem}
          </T>
        )}
        {!owes.length && (
          <T tone="muted" style={{ paddingHorizontal: 8 }}>
            Nothing owed yet. Say in the chat “Rahul owes me 500 for dinner”, or “read the trip group on Slack and note who owes what”.
          </T>
        )}
        {!!left.length && (
          <Section title="Left between you">
            {left.map((n) => (
              <Row
                key={`${n.who}-${n.to}-${n.currency}`}
                icon="table"
                title={shownLine(n)}
                detail={n.to === ME ? (apps ? 'Remind writes a message you see before it goes.' : 'Connect an app to remind them.') : 'Opposite debts taken off.'}
                action={n.to === ME && apps ? <Round label={`Remind ${n.who}`} icon="bell" onPress={() => remind(n.who)} /> : undefined}
              />
            ))}
          </Section>
        )}
        {!!open.length && !left.length && (
          <T tone="muted" style={{ paddingHorizontal: 8 }}>
            It all cancels out.
          </T>
        )}
        {!!checks.length && (
          <Section title="To check">
            <T type="small" tone="muted" style={{ paddingHorizontal: 20, paddingTop: 14 }}>
              Read in your chats or mail. They count once you confirm them.
            </T>
            {checks.map((o) => (
              <Row
                key={o.id}
                icon="alert"
                title={shownLine(o)}
                detail={`For ${o.what}, ${ago(o.at)}`}
                action={
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Round label={`Drop: ${o.what}`} icon="close" onPress={() => act(o.id, 'drop')} />
                    <Round label={`Confirm: ${o.what}`} icon="check" onPress={() => act(o.id, 'confirm')} />
                  </View>
                }
              />
            ))}
          </Section>
        )}
        {!!open.length && (
          <Section title="Open">
            {open.map((o) => (
              <Row key={o.id} title={o.what} detail={`${shownLine(o)}, ${ago(o.at)}`} onPress={() => goTo(o)} action={<Round label={`Paid back: ${o.what}`} icon="done" onPress={() => act(o.id, 'settle')} />} />
            ))}
          </Section>
        )}
        {!!paid.length && (
          <Section title="Paid back lately">
            {paid.map((o) => (
              <Row key={o.id} title={o.what} detail={`${shownLine(o)}, paid back ${ago(o.settled!)}`} tone="subtle" action={<Round label={`Not paid back: ${o.what}`} icon="back" onPress={() => act(o.id, 'unsettle')} />} />
            ))}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
