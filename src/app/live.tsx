import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';

import { fromWorks, type LiveRun, type LiveSource, showable } from '../core/watching';
import { clock } from '../logic/when';
import { Back, Button, Row, Screen, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

const STATE: Record<LiveRun['state'], string> = { running: 'Working', paused: 'Paused', done: 'Finished', failed: 'Stopped or did not work' };

/** The work going on now, from the world. A sandbox's own source goes in here beside it once it is there. */
function useSource(): LiveSource {
  const { bot } = useApp();
  return useMemo(() => fromWorks(bot, { stop: (message) => bot.stop(message) }), [bot]);
}

/** One run, line by line as it comes, with its latest screen and the controls its source has. */
function Watching({ source, id }: { source: LiveSource; id: string }) {
  const palette = usePalette();
  const { bot } = useApp();
  const [run, setRun] = useState<LiveRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => source.subscribe(id, setRun), [source, id]);
  if (!run) return <T tone="muted" style={{ padding: 20 }}>This work is not on the phone any more.</T>;
  const going = run.state === 'running' || run.state === 'paused';
  const press = (what: 'pause' | 'resume' | 'stop') => {
    const control = source[what];
    if (!control) return;
    setBusy(true);
    setProblem('');
    void control(id).catch(() => setProblem('That did not reach it. Try again.')).finally(() => setBusy(false));
  };
  return (
    <View style={{ gap: 16 }}>
      <View style={{ paddingHorizontal: 20, gap: 4 }}>
        <T type="heading">{run.title}</T>
        <T type="small" tone={run.state === 'failed' ? 'danger' : run.state === 'done' ? 'success' : 'muted'} accessibilityLiveRegion="polite">
          {STATE[run.state]}
          {run.on ? `, on ${run.on}` : ''}
        </T>
      </View>
      {showable(run.screen) && (
        <Image source={{ uri: run.screen }} accessibilityLabel="Its screen, a moment ago" resizeMode="contain" style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 16, backgroundColor: palette.surface2 }} />
      )}
      <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 10 }}>
        {run.lines.map((l, i) => (
          <View key={`${i} ${l.at}`} style={{ flexDirection: 'row', gap: 12 }}>
            <T type="small" tone="subtle">
              {clock(l.at)}
            </T>
            <T type={l.kind === 'output' ? 'body' : 'small'} tone={l.kind === 'error' ? 'danger' : l.kind === 'step' ? 'muted' : 'ink'} selectable style={{ flex: 1 }}>
              {l.text}
            </T>
          </View>
        ))}
        {!run.lines.length && <T tone="muted">Nothing yet.</T>}
      </View>
      {going && (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 8 }}>
          {run.state === 'running' && source.pause && <Button label="Pause" icon="pause" disabled={busy} style={{ flex: 1 }} onPress={() => press('pause')} />}
          {run.state === 'paused' && source.resume && <Button label="Resume" icon="play" disabled={busy} style={{ flex: 1 }} onPress={() => press('resume')} />}
          {source.stop && <Button label="Stop" icon="stop" kind="danger" disabled={busy} style={{ flex: 1 }} onPress={() => press('stop')} />}
        </View>
      )}
      {!!problem && (
        <T tone="danger" style={{ paddingHorizontal: 20 }} accessibilityLiveRegion="polite">
          {problem}
        </T>
      )}
      {!!run.thread && <Button label="Open the conversation" icon="chat" onPress={() => void bot.open(run.thread!).then(() => router.navigate('/'), () => {})} />}
    </View>
  );
}

/** What bots are doing now, to watch one of them work. */
export default function Live() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const source = useSource();
  // Read again whenever the world changes.
  const works = useWorld((w) => w.works);
  const runs = useMemo(() => source.runs(), [source, works]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <Back title={id ? 'Watching it work' : 'Working now'} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 20 }}>
        {id ? (
          <Watching source={source} id={id} />
        ) : runs.length ? (
          <Section title="Working on">
            {runs.map((r) => (
              <Row key={r.id} icon="eye" title={r.title} detail={[STATE[r.state], r.on && `on ${r.on}`, r.lines.at(-1)?.text].filter(Boolean).join(', ')} onPress={() => router.push({ pathname: '/live', params: { id: r.id } })} />
            ))}
          </Section>
        ) : (
          <T tone="muted" style={{ padding: 20 }}>
            Nothing is being worked on right now.
          </T>
        )}
      </ScrollView>
    </Screen>
  );
}
