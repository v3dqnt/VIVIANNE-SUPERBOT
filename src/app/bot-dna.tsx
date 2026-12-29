import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { Shards } from '../ui/Shards';
import { feel } from '../ui/feel';
import { Icon } from '../ui/Icon';
import type { BotStyle } from '../core/world';
import { hush, say } from '../phone/sound';
import { Back, Button, Field, Screen, Row, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotDna() {
  const { bot, apps, sarvam, settings } = useApp();
  const [connected, setConnected] = useState<{ name: string; slug: string }[]>([]);
  const [section, setSection] = useState<'life' | 'code'>('life');
  const [panel, open] = useState('');
  const toggle = (key: string) => open(panel === key ? '' : key);
  const [fact, setFact] = useState('');
  const local = useWorld((w) => w.botFacts);
  useEffect(() => {
    let live = true;
    if (apps) void apps.apps('').then((list) => {
      if (live) setConnected(list.filter((a) => a.connected && a.own));
    }, () => { if (live) setProblem('Could not refresh connected apps.'); });
    return () => { live = false; };
  }, [apps]);
  const { target, review } = useLocalSearchParams<{ target?: string; review?: string }>();
  const team = useWorld((w) => w.keptBots);
  const thread = useWorld((w) => w.current);
  const actor = team.find((b) => b.thread && b.thread === thread)?.id ?? 'prime';
  const current = team.find((b) => b.id === (target ?? actor));
  const draft = useWorld((w) => w.promptDrafts?.find((d) => review && d.thread === thread && d.actor === actor && d.target === target));
  const prime = useWorld((w) => w.primeInstructions);
  const mother = useWorld((w) => w.keptBots.find((b) => b.id && b.id === current?.mother));
  const [id] = useState(target ?? actor);
  const palette = usePalette();
  const primeStyle = useWorld((w) => w.primeStyle);
  const profile = current ?? primeStyle;
  const [hue, setHue] = useState<NonNullable<BotStyle['hue']>>(profile?.hue ?? 'work');
  const [place, setPlace] = useState<NonNullable<BotStyle['place']>>(profile?.place ?? 'auto');
  const [behavior, setBehavior] = useState<NonNullable<BotStyle['behavior']>>(profile?.behavior ?? 'adaptive');
  const [voice, setVoice] = useState<NonNullable<BotStyle['voice']>>(profile?.voice ?? 'default');
  const [previewing, setPreviewing] = useState<BotStyle['voice'] | null>(null);
  const previewToken = useRef(0);
  useEffect(() => () => { previewToken.current += 1; hush(); }, []);
  async function preview(key: NonNullable<BotStyle['voice']>) {
    if (previewing === key) {
      previewToken.current += 1;
      hush();
      setPreviewing(null);
      return;
    }
    if (!sarvam) return setProblem('Add your Sarvam key in Settings to preview voices.');
    const token = ++previewToken.current;
    setProblem('');
    setPreviewing(key);
    const played = await say(sarvam, 'Hi, this is how I sound.', { wanted: settings.language, voice: key }).catch(() => false);
    if (previewToken.current !== token) return;
    setPreviewing(null);
    if (!played) setProblem('Could not play this voice. Check your connection and Sarvam key.');
  }
  const original = current ? bot.keptBot(current.name)?.persona ?? '' : prime ?? '';
  const [text, setText] = useState(draft?.instructions ?? original);
  const [problem, setProblem] = useState('');
  if (!bot.mayEditBot(id) || (review && !draft)) return <Screen><Back title="Bot DNA" /><T>Open this bot or its parent to edit instructions.</T></Screen>;
  return <Screen>
    <Back title={draft ? 'Review instructions' : 'Bot settings'} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 24 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Shards state="resting" size={76} color={palette[hue]} />
        <T type="heading">{current?.name ?? 'Prime'}</T>
        <T type="small" tone="muted">{current ? 'Parent bots: Prime' + (current.mother ? ' and ' + (mother?.name ?? 'Retired') : '') : 'Coordinates your bots and shared memory'}</T>
        {!draft && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
          {([['work', 'Blue'], ['watch', 'Violet'], ['time', 'Teal'], ['success', 'Green'], ['warning', 'Gold']] as const).map(([key, label]) =>
            <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: hue === key }} accessibilityLabel={label + ' avatar'} onPress={() => setHue(key)}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ borderRadius: 18, padding: 3, borderWidth: 2, borderColor: hue === key ? palette.ink : 'transparent' }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: palette[key] }} />
              </View>
            </Pressable>)}
        </View>}
      </View>
      <Section title="Behavior">
      <View style={{ padding: 20, gap: 10 }}>
      {draft && <><T>Current instructions</T><T tone="muted">{original || 'Default'}</T></>}
      <T>{draft ? 'Proposed instructions' : 'Instructions'}</T>
      <Field accessibilityLabel="Instructions" multiline maxLength={2000} style={{ minHeight: 160, textAlignVertical: 'top' }} value={text} onChangeText={setText} placeholder="What should this bot do, and how should it reply?" />
      <T type="small" tone="muted">{text.length}/2000 for future replies</T>
      </View>
      {!draft && <>
        <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6, gap: 3 }}>
          <T type="row">Reply style</T>
          <T type="small" tone="muted">How this bot answers you</T>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Reply style">
          {([
            ['adaptive', 'Adaptive', 'Matches the task and your tone'],
            ['concise', 'Concise', 'Short and direct'],
            ['natural', 'Natural', 'Conversational and plain'],
            ['playful', 'Playful', 'Light when it fits'],
            ['thorough', 'Thorough', 'More detail and examples'],
          ] as const).map(([key, label, detail], index) => {
            const selected = behavior === key;
            return <Pressable key={key} accessibilityRole="radio" accessibilityLabel={`${label}. ${detail}`}
              accessibilityState={{ checked: selected }} aria-checked={selected}
              onPress={() => { if (!selected) { feel('tap'); setBehavior(key); } }}
              style={({ pressed }) => ({ minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14,
                borderTopWidth: index ? 1 : 0, borderTopColor: palette.hairline, backgroundColor: pressed ? palette.surface2 : 'transparent' })}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? palette.ink : palette.subtle,
                alignItems: 'center', justifyContent: 'center' }}>
                {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.ink }} />}
              </View>
              <View style={{ flex: 1, paddingVertical: 8, gap: 2 }}>
                <T>{label}</T>
                <T type="small" tone="muted">{detail}</T>
              </View>
            </Pressable>;
          })}
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6, gap: 3 }}>
          <T type="row">Speaking voice</T>
          <T type="small" tone="muted">Voice notes, read aloud, and calls</T>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Speaking voice">
          {([['default', 'Automatic'], ['male', 'Male'], ['female', 'Female']] as const).map(([key, label], index) => {
            const selected = voice === key;
            return <View key={key} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingRight: 16,
              borderTopWidth: index ? 1 : 0, borderTopColor: palette.hairline }}>
              <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} aria-checked={selected}
                onPress={() => { if (!selected) { feel('tap'); setVoice(key); } }}
                style={({ pressed }) => ({ minHeight: 64, flex: 1, paddingLeft: 20, flexDirection: 'row', alignItems: 'center', gap: 14,
                  backgroundColor: pressed ? palette.surface2 : 'transparent' })}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? palette.ink : palette.subtle,
                  alignItems: 'center', justifyContent: 'center' }}>
                  {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.ink }} />}
                </View>
                <T>{label}</T>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={(previewing === key ? 'Stop' : 'Preview') + ' ' + label.toLowerCase() + ' voice'}
                disabled={!sarvam} accessibilityState={{ disabled: !sarvam }} onPress={() => void preview(key)}
                style={({ pressed }) => ({ minHeight: 48, minWidth: 94, borderRadius: 14, paddingHorizontal: 10, flexDirection: 'row',
                  alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: palette.surface2,
                  opacity: !sarvam ? 0.45 : pressed ? 0.8 : 1 })}>
                <Icon name={previewing === key ? 'stop' : 'play'} size={16} color={palette.ink} />
                <T type="small">{previewing === key ? 'Stop' : 'Preview'}</T>
              </Pressable>
            </View>;
          })}
        </View>
        {!sarvam && <T type="small" tone="muted" style={{ paddingHorizontal: 20, paddingBottom: 12 }}>Add your Sarvam key in Settings to preview voices.</T>}
        <Row title="Run delegated jobs" value={{ auto: 'Automatic', pc: 'PC', cloud: 'Cloud' }[place]} end={panel === 'jobs' ? 'down' : 'next'} onPress={() => toggle('jobs')} />
        {panel === 'jobs' && ([
          ['auto', 'Automatic', 'Use an available PC or cloud worker.'],
          ['pc', 'PC', 'Use your linked computer.'],
          ['cloud', 'Cloud', 'Requires Sarvam. Project coding stays on your PC.'],
        ] as const).map(([key, label, detail]) =>
          <Row key={key} title={label} detail={detail} value={place === key ? 'Selected' : undefined} onPress={() => { setPlace(key); open(''); }} />)}
      </>}
      </Section>
      {!!problem && <T tone="danger">{problem}</T>}
      <Button label={draft ? 'Apply instructions' : 'Save changes'} kind="primary" disabled={!!current && !text.trim()} onPress={() => {
        if ((current?.id ?? 'prime') !== id || !bot.editBot(id, text, draft ? undefined : { hue, behavior, place, voice })) return setProblem('Reopen the bot and try again.');
        if (draft) bot.dismissDraft(draft.thread);
        router.back();
      }} />
      {draft && <Button label="Discard draft" onPress={() => { bot.dismissDraft(draft.thread); router.back(); }} />}
      {!draft && <>
      <Section title="Memory">
      {id === actor && <Row title="Private memory" detail="Only this bot on this phone" end={panel === 'memory' ? 'down' : 'next'} onPress={() => toggle('memory')} />}
      {id === actor && panel === 'memory' && <View style={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Personal" style={{ flex: 1 }} kind={section === 'life' ? 'primary' : 'secondary'} onPress={() => setSection('life')} />
          <Button label="Work" style={{ flex: 1 }} kind={section === 'code' ? 'primary' : 'secondary'} onPress={() => setSection('code')} />
        </View>
        <Field accessibilityLabel="Private fact" placeholder="Add a private fact" value={fact} maxLength={1000} multiline onChangeText={setFact} />
        <Button label={section === 'life' ? 'Save personal fact' : 'Save work fact'} disabled={!fact.trim()} onPress={() => {
          if (bot.saveLocal(id, section, fact)) setFact('');
          else setProblem('Check the active bot and its 200-fact limit.');
        }} />
        {(local ?? []).filter((f) => f.owner === id && f.part === section).map((f) =>
          <View key={f.id} style={{ gap: 8 }}>
            <T selectable>{f.text}</T>
            <Button label="Forget fact" onPress={() => bot.forgetLocal(f.id)} />
          </View>)}
        {!local?.some((f) => f.owner === id && f.part === section) && <T tone="muted">No facts yet. Ask me to remember something privately.</T>}
      </View>}
      <Row title="Shared memory" detail="Facts available across bots" onPress={() => router.push('/memory')} />
      </Section>
      {actor === 'prime' && current && <Section title="Permissions">
        <Row title="App access" value={String(current.apps?.length ?? 0) + ' allowed'} end={panel === 'apps' ? 'down' : 'next'} onPress={() => toggle('apps')} />
        {panel === 'apps' && <>
        <View style={{ paddingHorizontal: 20 }}>
        <T type="small" tone="muted">Choose which connected apps this bot can use. Account restrictions and action approvals still apply.</T></View>
        {[...new Set([...connected.map((a) => a.slug), ...(current.apps ?? [])])].map((slug) => {
          const enabled = current.apps?.includes(slug) === true;
          const name = connected.find((a) => a.slug === slug)?.name ?? slug;
          return <Row key={slug} title={name} action={<Switch accessibilityLabel={name} value={enabled}
            onValueChange={(allowed) => { if (!bot.grantApp(id, slug, allowed)) setProblem('Open Prime to change app access.'); }} />} />;
        })}
        <Row title="Connect apps" onPress={() => router.push('/apps')} />
        </>}
      </Section>}
      <Section title="Bots">
      {id === actor && team.filter((b) => b.id !== actor && b.id && bot.mayEditBot(b.id)).map((b) => (
        <Row key={b.id} title={b.name} mark={<Shards state="resting" size={36} color={palette[b.hue ?? 'work']} />} onPress={() => router.push({ pathname: '/bot-dna', params: { target: b.id! } })} />
      ))}
      {id === actor && <Row title="Create a child bot"  onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />}
      <Row title="Manage bots"  onPress={() => router.push('/share-bot')} />
      </Section>
      </>}
    </ScrollView>
  </Screen>;
}
