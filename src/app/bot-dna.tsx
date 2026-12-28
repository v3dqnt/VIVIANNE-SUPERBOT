import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { BotStyle } from '../core/world';
import { Back, Button, Field, Screen, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotDna() {
  const { bot, apps } = useApp();
  const [connected, setConnected] = useState<{ name: string; slug: string }[]>([]);
  const [section, setSection] = useState<'life' | 'code'>('life');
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
  const original = current ? bot.keptBot(current.name)?.persona ?? '' : prime ?? '';
  const [text, setText] = useState(draft?.instructions ?? original);
  const [problem, setProblem] = useState('');
  if (!bot.mayEditBot(id) || (review && !draft)) return <Screen><Back title="Bot DNA" /><T>Open this bot or its parent to edit instructions.</T></Screen>;
  return <Screen>
    <Back title={(current?.name ?? 'Prime') + ' · DNA'} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
      <T tone="muted">{current ? 'Father · Prime' + (current.mother ? '   Mother · ' + (mother?.name ?? 'Retired') : '') : 'Prime coordinates your bots. Leave blank for the default behavior.'}</T>
      {draft && <><T>Current instructions</T><T tone="muted">{original || 'Default'}</T></>}
      <T>{draft ? 'Proposed instructions' : 'Instructions'}</T>
      <Field accessibilityLabel="Instructions" multiline maxLength={2000} style={{ minHeight: 160, textAlignVertical: 'top' }} value={text} onChangeText={setText} placeholder="What should this bot do, and how should it reply?" />
      <T type="small" tone="muted">{text.length}/2000 · Applies to future replies. Permissions stay the same.</T>
      {!draft && <>
        <T type="heading">Icon color</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['work', 'Blue'], ['watch', 'Violet'], ['time', 'Teal'], ['success', 'Green'], ['warning', 'Gold']] as const).map(([key, label]) =>
            <View key={key} style={{ borderBottomWidth: 3, borderColor: palette[key] }}>
              <Button label={label} kind={hue === key ? 'primary' : 'secondary'} onPress={() => setHue(key)} />
            </View>)}
        </View>
        <T type="heading">Reply style</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {(['adaptive', 'concise', 'thorough'] as const).map((key) =>
            <Button key={key} label={key[0]!.toUpperCase() + key.slice(1)} kind={behavior === key ? 'primary' : 'secondary'} onPress={() => setBehavior(key)} />)}
        </View>
        <T type="heading">Delegated tasks</T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {([['auto', 'Automatic'], ['pc', 'PC'], ['cloud', 'Cloud']] as const).map(([key, label]) =>
            <Button key={key} label={label} kind={place === key ? 'primary' : 'secondary'} onPress={() => setPlace(key)} />)}
        </View>
        <T type="small" tone="muted">Automatic uses an available computer or cloud worker. Cloud requires Sarvam. Project coding still uses your PC.</T>
      </>}
      {!!problem && <T tone="danger">{problem}</T>}
      <Button label="Save DNA" kind="primary" disabled={!!current && !text.trim()} onPress={() => {
        if ((current?.id ?? 'prime') !== id || !bot.editBot(id, text, draft ? undefined : { hue, behavior, place })) return setProblem('Reopen the bot and try again.');
        if (draft) bot.dismissDraft(draft.thread);
        router.back();
      }} />
      {draft && <Button label="Discard draft" onPress={() => { bot.dismissDraft(draft.thread); router.back(); }} />}
      {id === actor && <>
        <T type="heading">Private memory</T>
        <T type="small" tone="muted">Saved on this phone for this bot. Open Settings → Memory for shared facts.</T>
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
      </>}
      {actor === 'prime' && current && <>
        <T type="heading">App access</T>
        <T type="small" tone="muted">Choose which connected apps this bot can use. Account restrictions and action approvals still apply.</T>
        {[...new Set([...connected.map((a) => a.slug), ...(current.apps ?? [])])].map((slug) => {
          const enabled = current.apps?.includes(slug) === true;
          return <Button key={slug} label={(enabled ? 'Revoke ' : 'Allow ') + (connected.find((a) => a.slug === slug)?.name ?? slug)}
            onPress={() => { if (!bot.grantApp(id, slug, !enabled)) setProblem('Open Prime to change app access.'); }} />;
        })}
        <Button label="Connect apps" onPress={() => router.push('/apps')} />
      </>}
      {id === actor && team.filter((b) => b.id !== actor && b.id && bot.mayEditBot(b.id)).map((b) => (
        <Button key={b.id} label={'Edit ' + b.name} onPress={() => router.push({ pathname: '/bot-dna', params: { target: b.id! } })} />
      ))}
      {id === actor && <Button label="Create a child bot"  onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />}
      <Button label="Shared memory" onPress={() => router.push('/memory')} />
      <Button label="Manage bots"  onPress={() => router.push('/share-bot')} />
    </ScrollView>
  </Screen>;
}
