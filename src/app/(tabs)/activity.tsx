import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import type { Watch } from '../../core/world';
import { type Day, type Did, week } from '../../logic/days';
import { isOpen, spokenAsk } from '../../logic/asks';
import { record, spokenRecord } from '../../logic/record';
import { spokenEvery } from '../../logic/repeat';
import { clock, day as nameOf } from '../../logic/when';
import { LOOKED_BACK } from '../../core/unasked';
import { STEPS } from '../../phone/engine';
import type { IconName } from '../../ui/Icon';
import { ago, Button, type Hue, Round, Row, Screen, Section, T, Title, usePalette } from '../../ui/kit';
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

/** Whether it works by itself, what it may still spend today, and the switch that stops it: one line. */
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
  if (spent?.used === null) {
    return (
      <View style={{ paddingHorizontal: 8, gap: 12 }}>
        <T tone="warning">Today’s limit could not be read, so nothing runs by itself.</T>
        <Button
          label="Start the day over"
          onPress={() => {
            bot.startDayOver();
            setSpent({ used: 0, of: STEPS });
          }}
        />
      </View>
    );
  }
  const used = Math.min(spent?.used ?? 0, spent?.of ?? STEPS);
  const color = paused || used >= STEPS * 0.9 ? palette.warning : palette.success;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 8 }}>
      <View aria-hidden style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <View style={{ flex: 1 }}>
        <T type="row">{paused ? 'Paused' : 'Working by itself'}</T>
        <T type="small" tone="muted">
          {track}
        </T>
        {!!spent && (
          <T type="small" tone="muted">
            {used} of {spent.of} steps today
          </T>
        )}
      </View>
      <Round label={paused ? 'Resume' : 'Pause'} icon={paused ? 'play' : 'pause'} onPress={() => bot.pause(!paused)} />
    </View>
  );
}

/** A look that found nothing for them; the second wording is what older lines say. */
const isQuiet = (d: Did) => /^(Kept quiet|Nothing worth telling)/.test(d.detail);

/** One line for what happened again and again with the same outcome: the newest, and how often. */
function folded(did: Did[]) {
  const same = new Map<string, { d: Did; times: number }>();
  for (const d of did) {
    const key = `${d.thread ?? ''}|${d.title.toLowerCase()}|${d.detail}`;
    const had = same.get(key);
    if (had) had.times += 1;
    else same.set(key, { d, times: 1 });
  }
  return [...same.values()];
}

/** What a line of the day is about: talk stays plain, and each other kind has its colour. */
function lookOf(d: Did): [IconName, Hue | undefined] {
  if (d.failed) return ['failed', 'danger'];
  if (d.thread && d.id.startsWith(`${d.thread}-`)) return ['chat', undefined];
  if (/^Called you/.test(d.detail)) return ['phone', 'time'];
  if (/^Reminded you/.test(d.detail)) return ['bell', 'time'];
  if (/^Pinged you/.test(d.detail)) return ['bell', 'watch'];
  if (/^Finished on/.test(d.detail)) return ['done', 'work'];
  return ['eye', 'watch'];
}

type Looked = Awaited<ReturnType<ReturnType<typeof useApp>['bot']['lookBack']>>;
const LOOKED: Record<Looked, { text: string; tone: 'ink' | 'muted' | 'warning' }> = {
  asked: { text: 'It asked you about one change in the chat. Nothing changes until you answer there.', tone: 'ink' },
  quiet: { text: 'It found nothing to change today.', tone: 'muted' },
  held: { text: 'It has a question for you. It is quiet at night, so you hear it in the morning.', tone: 'muted' },
  nothing: { text: 'Nothing to look back on yet today. Ask it something first.', tone: 'muted' },
  paused: { text: 'It is paused, so it does not look back. Resume it below first.', tone: 'warning' },
  'no-key': { text: 'It needs your Sarvam key to think. Add it in Settings.', tone: 'warning' },
  failed: { text: 'It could not look back just now. It tries again by itself, or you can try again.', tone: 'warning' },
};

/** The evening look back: when it last ran and what came of it, and the way to run it now. */
function LookBack({ now }: { now: number }) {
  const { bot, settings } = useApp();
  const log = useWorld((w) => w.log);
  const [busy, setBusy] = useState(false);
  const [came, setCame] = useState<Looked | null>(null);
  const lastly = log.find((e) => e.title === LOOKED_BACK);
  const when = settings.review ? 'Each evening after 9 pm' : 'Off in Settings, but you can still ask for it';
  const look = async () => {
    setBusy(true);
    setCame(null);
    const result = await bot.lookBack().catch((): Looked => 'failed');
    setBusy(false);
    setCame(result);
    if (result === 'asked') router.navigate('/');
  };
  return (
    <Section title="Looking back">
      <Row icon="clock" title={when} detail={lastly ? `Last, ${nameOf(lastly.at, now).toLowerCase()} at ${clock(lastly.at)}: ${lastly.detail}` : 'It asks about one change to how it works for you, and changes nothing until you answer.'} />
      <View style={{ padding: 16, gap: 12 }}>
        {!!came && (
          <T tone={LOOKED[came].tone} accessibilityLiveRegion="polite">
            {LOOKED[came].text}
          </T>
        )}
        <Button label={busy ? 'Looking back…' : 'Look back at today now'} icon="search" disabled={busy} onPress={() => void look()} />
      </View>
    </Section>
  );
}

const every = (minutes: number) => (minutes % 60 === 0 ? (minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`) : `every ${minutes} minutes`);
/** How they are told, how often it looks, and how the last look went. */
function watching(w: Watch, now: number) {
  if (w.state === 'failing') return w.error ?? 'The last look did not work.';
  const how = w.call === undefined ? '' : w.call ? 'Calls you. ' : 'Pings you. ';
  return `${how}Looks ${every(w.every_minutes)}${w.checkedAt ? `, last ${ago(w.checkedAt, now)}` : ''}`;
}
const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Day by day: what was talked about and done, and for today what goes on and what is still to come. */
export default function Activity() {
  const { bot } = useApp();
  const works = useWorld((w) => w.works);
  const watches = useWorld((w) => w.watches);
  const reminders = useWorld((w) => w.reminders);
  const chains = useWorld((w) => w.chains);
  const asks = useWorld((w) => w.asks);
  const placed = useWorld((w) => w.placed);
  const outbox = useWorld((w) => w.outbox);
  const log = useWorld((w) => w.log);
  const threads = useWorld((w) => w.threads);
  const owes = useWorld((w) => w.owes);
  const [now, setNow] = useState(Date.now);
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  const owing = useMemo(() => {
    const [open, checks] = [owes.filter((o) => !o.settled && !o.check).length, owes.filter((o) => !o.settled && o.check).length];
    return [open && `${open} open`, checks && `${checks} to check`].filter(Boolean).join(', ') || 'Nothing owed';
  }, [owes]);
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
  const [all, setAll] = useState(false);
  const [quiet, told] = [shown.did.filter(isQuiet), shown.did.filter((d) => !isQuiet(d))];
  const entry = ({ d, times }: { d: Did; times: number }) => {
    const known = d.thread && threads.some((t) => t.id === d.thread);
    const [icon, hue] = lookOf(d);
    return <Row key={d.id} icon={icon} hue={hue} title={d.title} detail={times > 1 ? `${d.detail} ${times} times.` : d.detail} value={clock(d.at)} onPress={known ? () => go(d.thread) : undefined} />;
  };
  return (
    <Screen>
      <Title>Activity</Title>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Alone />
        {!!running.length && (
          <Section title="Now">
            {running.map((w) => (
              <Row
                key={w.id}
                icon="eye"
                hue="work"
                title={w.title}
                label={`Watch it work: ${w.title}`}
                detail={`${w.on ? `On ${w.on}, since` : 'Since'} ${clock(w.at)}`}
                onPress={() => router.push({ pathname: '/live', params: { id: w.id } })}
                action={<Round label={`Open the conversation: ${w.title}`} icon="chat" onPress={() => go(w.thread)} />}
              />
            ))}
          </Section>
        )}
        {isToday && !running.length && works.some((w) => dayOf(w.at) === today) && (
          <Section title="Work">
            <Row icon="eye" hue="work" title="Work done today" detail="How each went, step by step." onPress={() => router.push('/live')} />
          </Section>
        )}
        {!!outbox.length && (
          <Section title="Waiting for a connection">
            {outbox.map((o) => (
              <Row
                key={o.id}
                icon="clock"
                title={o.hidden ? 'Telling you what came of your yes' : o.text || (o.voice ? 'A voice note' : 'Your files')}
                detail={`${dayOf(o.at) === today ? 'Today' : new Date(o.at).toDateString().slice(4, 10)}, ${clock(o.at)}. Goes by itself.`}
                onPress={() => go(o.thread)}
                action={<Round label={`Don’t send: ${o.text || 'this'}`} icon="close" onPress={() => void bot.stop(o.id)} />}
              />
            ))}
            <View style={{ padding: 16 }}>
              <Button label="Try now" onPress={() => void bot.sendWaiting()} />
            </View>
          </Section>
        )}
        {!!(reminders.length || placed.length) && (
          <Section title="Coming up">
            {[...reminders].sort((a, b) => a.at - b.at).map((r) => (
              <Row
                key={r.id}
                icon={r.call ? 'phone' : 'bell'}
                hue="time"
                title={r.text}
                detail={`${dayOf(r.at) === today ? 'Today' : new Date(r.at).toDateString().slice(4, 10)}, ${clock(r.at)}${r.every ? `, ${spokenEvery(r.every)}` : ''}`}
                action={<Round label={`Forget: ${r.text}`} icon="close" fill="transparent" onPress={() => bot.stopKeeping(r.id)} />}
              />
            ))}
            {placed.map((p) => (
              <Row
                key={p.id}
                icon={p.call ? 'phone' : 'place'}
                title={p.text}
                detail={`When you reach ${p.place}`}
                onPress={() => router.push('/places')}
                action={<Round label={`Forget: ${p.text}`} icon="close" onPress={() => bot.stopKeeping(p.id)} />}
              />
            ))}
          </Section>
        )}
        {!!looking.length && (
          <Section title="Watching">
            {looking.map((w) => (
              <Row
                key={w.id}
                icon={w.state === 'failing' ? 'alert' : 'search'}
                hue={w.state === 'failing' ? 'danger' : 'watch'}
                title={w.why}
                tone={w.state === 'failing' ? 'danger' : 'muted'}
                detail={`${watching(w, now)}${w.chain && chains.some((c) => c.id === w.chain) ? ' · sets off a chain' : ''}`}
                action={<Round label={`Stop: ${w.why}`} icon="close" fill="transparent" onPress={() => bot.stopKeeping(w.id)} />}
              />
            ))}
          </Section>
        )}
        {isToday && (
          <Section title="Kept for you">
            <Row icon="table" title="Who owes what" detail={owing} onPress={() => router.push('/owes')} />
          </Section>
        )}
        {isToday && (
          <Section title="Chains">
            <Row
              icon="commit"
              title={chains.length ? `${chains.length} ${chains.length === 1 ? 'chain' : 'chains'}` : 'No chains yet'}
              detail={chains.some((c) => c.waits?.kind === 'yes') ? 'One waits for your yes' : 'Steps that run one after another'}
              tone={chains.some((c) => c.waits?.kind === 'yes') ? 'warning' : 'muted'}
              onPress={() => router.push('/chains')}
            />
          </Section>
        )}
        {isToday && (
          <Section title="Asked for you">
            {asking.map((a) => (
              <Row key={a.id} icon={a.sent ? 'clock' : 'send'} title={`${a.who}: ${a.question}`} detail={spokenAsk(a)} tone={a.sent ? 'muted' : 'warning'} action={<Round label={`Stop waiting for ${a.who}`} icon="close" onPress={() => bot.stopKeeping(a.id)} />} />
            ))}
            <Row icon="inbox" title={asking.length ? 'Everything asked for you' : asks.length ? 'What came back' : 'Nothing asked yet'} detail={asks.length ? undefined : 'Say: ask Priya when the lease starts'} onPress={() => router.push('/asked')} />
          </Section>
        )}
        {isToday && <LookBack now={now} />}
        <View style={{ gap: 12 }}>
          <Week days={days} chosen={shown.start} now={now} onChoose={(start) => { setAll(false); setPicked(start === today ? null : start); }} />
          <Section title={nameOf(shown.start, now)}>
            {folded(told).map(entry)}
            {all && folded(quiet).map(entry)}
            {!!quiet.length && <Row title={`${quiet.length} ${quiet.length === 1 ? 'look' : 'looks'} with nothing to tell`} end="down" label={all ? 'Hide the looks with nothing to tell' : 'Show the looks with nothing to tell'} onPress={() => setAll(!all)} />}
            {!shown.did.length && (
              <T tone="muted" style={{ padding: 20 }}>
                {isToday ? 'Nothing yet today' : 'Nothing on this day'}
              </T>
            )}
          </Section>
        </View>
      </ScrollView>
    </Screen>
  );
}
