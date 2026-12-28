import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, type NativeScrollEvent, ScrollView, View } from 'react-native';

import { atEnd, fromWorks, type LiveRun, type LiveSource, showable, took } from '../core/watching';
import { clock } from '../logic/when';
import { Back, Button, Round, Row, Screen, Section, T, useAccessibilityFlag, usePalette } from '../ui/kit';
import { useWhileOpen } from '../ui/live';
import { useApp, useWorld } from '../ui/state';

const STATE: Record<LiveRun['state'], string> = { running: 'Working', paused: 'Paused', done: 'Finished', failed: 'Stopped or did not work' };
/** How long it looks for a run before saying it is not there. A sandbox's source may take a moment to answer. */
const LOOKING_MS = 4000;

/** The work going on now, from the world. A sandbox's own source goes in here beside it once it is there. */
function useSource(): LiveSource {
  const { bot } = useApp();
  return useMemo(() => fromWorks(bot, { stop: (message) => bot.stop(message) }), [bot]);
}

/** Now, again every half minute while the screen is in front, for "so far". */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useWhileOpen(useCallback(async () => setNow(Date.now()), []));
  return now;
}

/** The conversation, where the work was asked for and its result is. */
function useOpen() {
  const { bot } = useApp();
  return (thread?: string) => {
    if (thread) void bot.open(thread).then(() => router.navigate('/'), () => {});
  };
}

const said = (run: LiveRun, now: number) => [STATE[run.state], run.on && `on ${run.on}`, run.started !== undefined && `started ${clock(run.started)}`, took(run, now)].filter(Boolean).join(' · ');

/** One run, line by line as it comes, with its latest screen and the controls its source has. */
function Watching({ source, id, run, now }: { source: LiveSource; id: string; run: LiveRun; now: number }) {
  const palette = usePalette();
  const open = useOpen();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const going = run.state === 'running' || run.state === 'paused';
  const press = (what: 'pause' | 'resume' | 'stop') => {
    const control = source[what];
    if (!control) return;
    setBusy(true);
    setProblem('');
    void control(id).catch(() => setProblem('That did not reach it. Check the connection, and try again.')).finally(() => setBusy(false));
  };
  return (
    <View style={{ gap: 16 }}>
      <View style={{ paddingHorizontal: 20, gap: 4 }}>
        <T type="heading">{run.title}</T>
        <T type="small" tone={run.state === 'failed' ? 'danger' : run.state === 'done' ? 'success' : 'muted'} accessibilityLiveRegion="polite">
          {said(run, now)}
        </T>
      </View>
      {showable(run.screen) && (
        <Image source={{ uri: run.screen }} accessibilityLabel="Its screen, a moment ago" resizeMode="contain" style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 16, backgroundColor: palette.surface2 }} />
      )}
      <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 10 }}>
        {run.lines.map((l, i) => (
          <View key={`${i} ${l.at}`} style={{ flexDirection: 'row', gap: 12 }}>
            <T type="small" tone="subtle" style={{ minWidth: 44 }}>
              {clock(l.at)}
            </T>
            <T type={l.kind === 'output' ? 'body' : 'small'} tone={l.kind === 'error' ? 'danger' : l.kind === 'step' ? 'muted' : 'ink'} selectable style={{ flex: 1 }}>
              {l.text}
            </T>
          </View>
        ))}
        {!run.lines.length && (
          <T tone="muted">{going ? 'It has begun. Each step shows here as it comes.' : 'It said nothing on the way.'}</T>
        )}
      </View>
      {going ? (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 8 }}>
          {run.state === 'running' && source.pause && <Button label="Pause" icon="pause" disabled={busy} style={{ flex: 1 }} onPress={() => press('pause')} />}
          {run.state === 'paused' && source.resume && <Button label="Resume" icon="play" disabled={busy} style={{ flex: 1 }} onPress={() => press('resume')} />}
          {source.stop && <Button label={busy ? 'Stopping…' : 'Stop'} icon="stop" kind="danger" disabled={busy} style={{ flex: 1 }} onPress={() => press('stop')} />}
        </View>
      ) : (
        <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 12 }} accessibilityLiveRegion="polite">
          <T tone={run.state === 'done' ? 'success' : 'danger'}>
            {run.state === 'done' ? 'Finished' : 'It stopped'}
            {run.ended ? ` at ${clock(run.ended)}` : ''}
            {run.ended && run.started !== undefined ? `, ${took(run, now)}` : ''}.{' '}
            {run.thread ? (run.state === 'done' ? 'Its result is in the conversation.' : 'The conversation says what happened, and you can ask again there.') : ''}
          </T>
          {!!run.thread && <Button label={run.state === 'done' ? 'See the result' : 'Open the conversation'} icon="chat" kind="primary" onPress={() => open(run.thread)} />}
        </View>
      )}
      {!!problem && (
        <T tone="danger" style={{ paddingHorizontal: 20 }} accessibilityLiveRegion="polite">
          {problem}
        </T>
      )}
    </View>
  );
}

/** One run, followed: it scrolls with what comes while you are at the end, and stays where you are when you are not. */
function Following({ source, id }: { source: LiveSource; id: string }) {
  const palette = usePalette();
  const open = useOpen();
  const now = useNow();
  const still = useAccessibilityFlag('reduceMotion');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const following = useRef(true);
  const [behind, setBehind] = useState(false);
  const [run, setRun] = useState<LiveRun | null>(null);
  const [looked, setLooked] = useState(false);
  useEffect(() => source.subscribe(id, setRun), [source, id]);
  useEffect(() => {
    const timer = setTimeout(() => setLooked(true), LOOKING_MS);
    return () => clearTimeout(timer);
  }, [id]);
  const onScroll = ({ nativeEvent: e }: { nativeEvent: NativeScrollEvent }) => {
    following.current = atEnd({ offset: e.contentOffset.y, content: e.contentSize.height, view: e.layoutMeasurement.height });
    if (following.current) setBehind(false);
  };
  const latest = () => {
    following.current = true;
    setBehind(false);
    scroll.current?.scrollToEnd({ animated: !still });
  };
  return (
    <>
      <Back title={run?.state === 'done' || run?.state === 'failed' ? 'How it went' : 'Watching it work'}>
        {!!run?.thread && <Round label="Open the conversation" icon="chat" onPress={() => open(run.thread)} />}
      </Back>
      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (following.current) scroll.current?.scrollToEnd({ animated: !still });
          else setBehind(true);
        }}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 96, gap: 20 }}
      >
        {run ? (
          <Watching source={source} id={id} run={run} now={now} />
        ) : !looked ? (
          <T tone="muted" style={{ padding: 20 }} accessibilityLiveRegion="polite">
            Finding it…
          </T>
        ) : (
          <View style={{ padding: 20, gap: 12 }}>
            <T tone="muted">This work is not on the phone any more. It may have been from before you signed in here.</T>
            <Button label="See what is working now" onPress={() => router.replace('/live')} />
          </View>
        )}
      </ScrollView>
      {behind && (run?.state === 'running' || run?.state === 'paused') && (
        <View style={{ position: 'absolute', right: 20, bottom: 28 }}>
          <Round label="Go to the latest" icon="down" fill={palette.surface3} onPress={latest} />
        </View>
      )}
    </>
  );
}

/** What bots are doing now, and what they did lately, to watch one of them work. */
function Runs({ source }: { source: LiveSource }) {
  const open = useOpen();
  const now = useNow();
  // Read again whenever the world changes.
  const works = useWorld((w) => w.works);
  const threads = useWorld((w) => w.threads);
  const runs = useMemo(() => source.runs(), [source, works, threads]); // eslint-disable-line react-hooks/exhaustive-deps
  const ended = useMemo(() => source.ended?.() ?? [], [source, works, threads]); // eslint-disable-line react-hooks/exhaustive-deps
  const watch = (id: string) => router.push({ pathname: '/live', params: { id } });
  const row = (r: LiveRun) => (
    <Row
      key={r.id}
      icon={r.state === 'done' ? 'done' : r.state === 'failed' ? 'failed' : 'eye'}
      title={r.title}
      detail={[said(r, now), r.lines.at(-1)?.text].filter(Boolean).join('. ')}
      tone={r.state === 'failed' ? 'danger' : 'muted'}
      label={`Watch it work: ${r.title}`}
      onPress={() => watch(r.id)}
      action={r.thread ? <Round label={`Open the conversation: ${r.title}`} icon="chat" onPress={() => open(r.thread)} /> : undefined}
    />
  );
  return (
    <>
      <Back title="Work" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        {runs.length ? (
          <Section title="Working on">{runs.map(row)}</Section>
        ) : (
          <T tone="muted" style={{ padding: 20 }}>
            Nothing is being worked on right now. Ask in a chat for code or files to be made, such as “make me a page for my bakery”, and watch it here as it goes.
          </T>
        )}
        {!!ended.length && <Section title="Lately">{ended.map(row)}</Section>}
      </ScrollView>
    </>
  );
}

/** `id`: one work to watch. `message`: the reply a work belongs to, as the chat knows it. Neither: what goes on. */
export default function Live() {
  const { id, message } = useLocalSearchParams<{ id?: string; message?: string }>();
  const source = useSource();
  const works = useWorld((w) => w.works);
  const watched = id ?? (message ? works.find((w) => w.message === message)?.id : undefined);
  return <Screen>{watched ? <Following key={watched} source={source} id={watched} /> : <Runs source={source} />}</Screen>;
}
