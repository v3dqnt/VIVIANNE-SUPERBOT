import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { type Day, week } from '../../logic/days';
import { isOpen, spokenAsk } from '../../logic/asks';
import { record, spokenRecord } from '../../logic/record';
import { spokenEvery } from '../../logic/repeat';
import { clock, day as nameOf } from '../../logic/when';
import { STEPS } from '../../phone/engine';
import { Button, Round, Row, Screen, Section, T, Title, usePalette } from '../../ui/kit';
import { useWhileOpen } from '../../ui/live';
import { useApp, useWorld } from '../../ui/state';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The last seven days. A bar says how much happened on each. */
function Week({ days, chosen, now, onChoose }: { days: Day[]; chosen: number; now: number; onChoose: (start: number) => void }) {
  const palette = usePalette();
  const most = Math.max(1, ...days.map((d) => d.did.length));
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4 }}>
      {days.map((d) => {
        const on = d.start === chosen;
        const date = new Date(d.start);
        return (
          <Pressable
            key={d.start}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${nameOf(d.start, now)}, ${d.did.length} things`}
            onPress={() => onChoose(d.start)}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 18, backgroundColor: on ? palette.surface3 : pressed ? palette.surface2 : 'transparent' })}
          >
            <View style={{ height: 36, justifyContent: 'flex-end' }}>
              <View style={{ width: 6, borderRadius: 3, height: d.did.length ? 6 + (30 * d.did.length) / most : 3, backgroundColor: d.did.length ? (on ? palette.ink : palette.muted) : palette.surface3 }} />
            </View>
            <T type="label" tone={on ? 'ink' : 'subtle'}>
              {LETTERS[date.getDay()]}
            </T>
            <T type="small" tone={on ? 'ink' : 'muted'}>
              {date.getDate()}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What it may still spend today by itself, and the switch that stops all of it. */
function Alone() {
  const palette = usePalette();
  const { bot } = useApp();
  const paused = useWorld((w) => w.paused);
  const log = useWorld((w) => w.log);
  const works = useWorld((w) => w.works);
  const [spent, setSpent] = useState<{ used: number | null; of: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  useWhileOpen(useCallback(async () => {
    setSpent({ used: bot.used(), of: STEPS });
    setNow(Date.now());
  }, [bot]));
  const track = useMemo(() => spokenRecord(record(log, works, now)), [log, works, now]);
  const part = spent?.used ? Math.min(1, spent.used / spent.of) : 0;
  return (
    <View style={{ paddingHorizontal: 8, gap: 12 }}>
      <T type="heading">{paused ? 'Paused' : 'Working by itself'}</T>
      <T type="small" tone="muted">
        {track}
      </T>
      {spent && spent.used !== null && (
        <>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.surface2, overflow: 'hidden' }}>
            <View style={{ height: 6, borderRadius: 3, width: `${part * 100}%`, backgroundColor: part < 0.9 ? palette.ink : palette.warning }} />
          </View>
          <T type="small" tone="muted">
            {spent.used} of {spent.of} steps today
          </T>
        </>
      )}
      {spent?.used === null && (
        <>
          <T tone="warning">Today’s limit could not be read, so nothing runs by itself.</T>
          <Button
            label="Start the day over"
            onPress={() => {
              bot.startDayOver();
              setSpent({ used: 0, of: STEPS });
            }}
          />
        </>
      )}
      <Button label={paused ? 'Resume' : 'Pause'} icon={paused ? 'play' : 'pause'} onPress={() => bot.pause(!paused)} />
    </View>
  );
}

const every = (minutes: number) => (minutes % 60 === 0 ? (minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`) : `every ${minutes} minutes`);
const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Day by day: what was talked about and done, and for today what goes on and what is still to come. */
export default function Activity() {
  const { bot } = useApp();
  const works = useWorld((w) => w.works);
  const watches = useWorld((w) => w.watches);
  const reminders = useWorld((w) => w.reminders);
  const asks = useWorld((w) => w.asks);
  const log = useWorld((w) => w.log);
  const threads = useWorld((w) => w.threads);
  const [now, setNow] = useState(Date.now);
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  const today = dayOf(now);
  const days = useMemo(() => week({ threads, log }, today), [threads, log, today]);
  /** `null` is today, also when that becomes another day. */
  const [picked, setPicked] = useState<number | null>(null);
  const shown = days.find((d) => d.start === picked) ?? days.at(-1)!;
  const isToday = shown.start === today;
  const running = works.filter((w) => w.state === 'running');
  const asking = asks.filter(isOpen);
  // What waits for an answer shows with what was asked.
  const looking = watches.filter((w) => !asks.some((a) => a.watch === w.id));
  const go = (thread?: string) => {
    if (thread) void bot.open(thread).then(() => router.navigate('/'), () => {});
  };
  return (
    <Screen>
      <Title>Activity</Title>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Week days={days} chosen={shown.start} now={now} onChoose={(start) => setPicked(start === today ? null : start)} />
        {isToday && !!running.length && (
          <Section title="Working on">
            {running.map((w) => (
              <Row key={w.id} icon="eye" title={w.title} detail={`${w.on ? `On ${w.on}, since` : 'Since'} ${clock(w.at)}`} onPress={() => go(w.thread)} />
            ))}
          </Section>
        )}
        {isToday && !!reminders.length && (
          <Section title="Coming up">
            {[...reminders].sort((a, b) => a.at - b.at).map((r) => (
              <Row
                key={r.id}
                icon={r.call ? 'phone' : 'bell'}
                title={r.text}
                detail={`${dayOf(r.at) === today ? 'Today' : new Date(r.at).toDateString().slice(4, 10)}, ${clock(r.at)}${r.every ? `, ${spokenEvery(r.every)}` : ''}`}
                action={<Round label={`Forget: ${r.text}`} icon="close" onPress={() => bot.stopKeeping(r.id)} />}
              />
            ))}
          </Section>
        )}
        <Section title={nameOf(shown.start, now)}>
          {shown.did.map((d) => {
            const known = d.thread && threads.some((t) => t.id === d.thread);
            return <Row key={d.id} icon={d.failed ? 'failed' : d.id.startsWith(`${d.thread}-`) ? 'chat' : 'done'} title={d.title} detail={`${clock(d.at)}. ${d.detail}`} onPress={known ? () => go(d.thread) : undefined} />;
          })}
          {!shown.did.length && (
            <T tone="muted" style={{ padding: 20 }}>
              {isToday ? 'Nothing yet today' : 'Nothing on this day'}
            </T>
          )}
        </Section>
        {isToday && (
          <Section title="Asked for you">
            {asking.map((a) => (
              <Row key={a.id} icon={a.sent ? 'clock' : 'send'} title={`${a.who}: ${a.question}`} detail={spokenAsk(a)} tone={a.sent ? 'muted' : 'warning'} action={<Round label={`Stop waiting for ${a.who}`} icon="close" onPress={() => bot.stopKeeping(a.id)} />} />
            ))}
            <Row icon="inbox" title={asking.length ? 'Everything asked for you' : asks.length ? 'What came back' : 'Nothing asked yet'} detail={asks.length ? undefined : 'Say: ask Priya when the lease starts'} onPress={() => router.push('/asked')} />
          </Section>
        )}
        {isToday && !!looking.length && (
          <Section title="Watching">
            {looking.map((w) => (
              <Row key={w.id} icon="search" title={w.why} detail={`Looks ${every(w.every_minutes)}`} action={<Round label={`Stop: ${w.why}`} icon="close" onPress={() => bot.stopKeeping(w.id)} />} />
            ))}
          </Section>
        )}
        {isToday && <Alone />}
      </ScrollView>
    </Screen>
  );
}
