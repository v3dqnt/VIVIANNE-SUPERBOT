import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { clock, day } from '../../logic/when';
import { ago, Button, Round, Row, Screen, Section, T, Title, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { STEPS } from '../../phone/engine';
import { useApp, useWorld } from '../../ui/state';

/** What it may still spend today by itself, and the switch that stops all of it. */
function Today() {
  const palette = usePalette();
  const { bot } = useApp();
  const paused = useWorld((w) => w.paused);
  const [spent, setSpent] = useState<{ used: number | null; of: number } | null>(null);
  useWhileOpen(useCallback(async () => setSpent({ used: bot.used(), of: STEPS }), [bot]));
  const part = spent?.used ? Math.min(1, spent.used / spent.of) : 0;
  return (
    <View style={{ paddingHorizontal: 8, gap: 12 }}>
      <T type="heading">{paused ? 'Paused. I only answer.' : 'I am on, also when you are not'}</T>
      {spent && spent.used !== null && (
        <>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.surface2, overflow: 'hidden' }}>
            <View style={{ height: 6, borderRadius: 3, width: `${part * 100}%`, backgroundColor: part < 0.9 ? palette.ink : palette.warning }} />
          </View>
          <T type="small" tone="muted">
            {spent.used} of {spent.of} steps used today without being asked
          </T>
        </>
      )}
      {spent?.used === null && (
        <>
          <T tone="warning">Today’s limits could not be read, so I do nothing by myself. You can start the day over.</T>
          <Button
            label="Start the day over"
            onPress={() => {
              bot.startDayOver();
              setSpent({ used: 0, of: STEPS });
            }}
          />
        </>
      )}
      <Button label={paused ? 'Go on' : 'Pause'} icon={paused ? 'play' : 'pause'} onPress={() => bot.pause(!paused)} />
    </View>
  );
}

const every = (minutes: number) => (minutes % 60 === 0 ? (minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`) : `every ${minutes} minutes`);

export default function Activity() {
  const { bot } = useApp();
  const works = useWorld((w) => w.works);
  const watches = useWorld((w) => w.watches);
  const reminders = useWorld((w) => w.reminders);
  const log = useWorld((w) => w.log);
  const [now, setNow] = useState(Date.now);
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  const running = works.filter((w) => w.state === 'running');
  const go = (thread: string) => {
    void bot.open(thread).catch(() => {});
    router.navigate('/');
  };
  return (
    <Screen>
      <Title>Activity</Title>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Today />
        {!!running.length && (
          <Section title="Working on">
            {running.map((w) => (
              <Row key={w.id} icon="eye" title={w.title} detail={`Since ${clock(w.at)}`} onPress={() => go(w.thread)} />
            ))}
          </Section>
        )}
        {!!watches.length && (
          <Section title="Keeping an eye on">
            {watches.map((w) => (
              <Row key={w.id} icon="search" title={w.why} detail={`Looks ${every(w.every_minutes)}`} action={<Round label={`Stop: ${w.why}`} icon="close" onPress={() => bot.stopKeeping(w.id)} />} />
            ))}
          </Section>
        )}
        {!!reminders.length && (
          <Section title="Reminders">
            {[...reminders].sort((a, b) => a.at - b.at).map((r) => (
              <Row
                key={r.id}
                icon={r.call ? 'phone' : 'bell'}
                title={r.text}
                detail={`${new Date(r.at).toDateString() === new Date(now).toDateString() ? 'Today' : new Date(r.at).toDateString().slice(4, 10)}, ${clock(r.at)}`}
                action={<Round label={`Forget: ${r.text}`} icon="close" onPress={() => bot.stopKeeping(r.id)} />}
              />
            ))}
          </Section>
        )}
        <Section title="Lately">
          {log.map((e) => (
            <Row key={e.id} icon={e.state === 'done' ? 'done' : 'failed'} title={e.title} detail={`${e.detail} ${day(e.at, now) === 'Today' ? ago(e.at, now) : `${day(e.at, now)}, ${clock(e.at)}`}`} />
          ))}
          {!log.length && (
            <T tone="muted" style={{ padding: 20 }}>
              What I do by myself is written here. Tell me what to watch, or when to remind you.
            </T>
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
