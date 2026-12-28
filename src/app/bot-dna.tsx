import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Back, Button, Field, Screen, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotDna() {
  const { bot } = useApp();
  const { target, review } = useLocalSearchParams<{ target?: string; review?: string }>();
  const team = useWorld((w) => w.keptBots);
  const thread = useWorld((w) => w.current);
  const actor = team.find((b) => b.thread && b.thread === thread)?.id ?? 'prime';
  const current = team.find((b) => b.id === (target ?? actor));
  const draft = useWorld((w) => w.promptDrafts?.find((d) => review && d.thread === thread && d.actor === actor && d.target === target));
  const prime = useWorld((w) => w.primeInstructions);
  const mother = useWorld((w) => w.keptBots.find((b) => b.id && b.id === current?.mother));
  const [id] = useState(target ?? actor);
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
      {!!problem && <T tone="danger">{problem}</T>}
      <Button label="Save DNA" kind="primary" disabled={!!current && !text.trim()} onPress={() => {
        if ((current?.id ?? 'prime') !== id || !bot.editBot(id, text)) return setProblem('Reopen the bot and try again.');
        if (draft) bot.dismissDraft(draft.thread);
        router.back();
      }} />
      {draft && <Button label="Discard draft" onPress={() => { bot.dismissDraft(draft.thread); router.back(); }} />}
      {id === actor && team.filter((b) => b.id !== actor && b.id && bot.mayEditBot(b.id)).map((b) => (
        <Button key={b.id} label={'Edit ' + b.name} onPress={() => router.push({ pathname: '/bot-dna', params: { target: b.id! } })} />
      ))}
      {id === actor && <Button label="Create a child bot"  onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />}
      <Button label="Manage bots" onPress={() => router.push('/share-bot')} />
    </ScrollView>
  </Screen>;
}
