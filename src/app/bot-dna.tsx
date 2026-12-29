import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { Shards } from '../ui/Shards';
import type { BotStyle } from '../core/world';
import { Back, Button, Field, Screen, Row, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotDna() {
  const { bot, apps } = useApp();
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
        <Row title="Reply style" value={{ adaptive: 'Adaptive', concise: 'Concise', thorough: 'Thorough', playful: 'Playful', natural: 'Natural' }[behavior]} end={panel === 'style' ? 'down' : 'next'} onPress={() => toggle('style')} />
        {panel === 'style' && (['adaptive', 'concise', 'natural', 'playful', 'thorough'] as const).map((key) =>
          <Row key={key} title={key[0]!.toUpperCase() + key.slice(1)} value={behavior === key ? 'Selected' : undefined} onPress={() => { setBehavior(key); open(''); }} />)}
        <Row title="Speaking voice" detail="Used for voice notes, read aloud, and calls" value={{ default: 'Automatic', male: 'Male', female: 'Female' }[voice]} end={panel === 'voice' ? 'down' : 'next'} onPress={() => toggle('voice')} />
        {panel === 'voice' && (['default', 'male', 'female'] as const).map((key) =>
          <Row key={key} title={{ default: 'Automatic', male: 'Male', female: 'Female' }[key]} value={voice === key ? 'Selected' : undefined} onPress={() => { setVoice(key); open(''); }} />)}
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
