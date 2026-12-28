import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Back, Button, Field, Screen, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotDna() {
  const { bot } = useApp();
  const current = useWorld((w) => w.keptBots.find((b) => b.thread && b.thread === w.current) ?? w.keptBots.find((b) => b.name === w.wearing?.name));
  const prime = useWorld((w) => w.primeInstructions);
  const mother = useWorld((w) => w.keptBots.find((b) => b.id && b.id === current?.mother));
  const [id] = useState(current?.id ?? 'prime');
  const [text, setText] = useState(() => current ? bot.keptBot(current.name)?.persona ?? '' : prime ?? '');
  const [problem, setProblem] = useState('');
  return <Screen>
    <Back title={(current?.name ?? 'Prime') + ' · DNA'} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
      <T tone="muted">{current ? 'Father · Prime' + (current.mother ? '   Mother · ' + (mother?.name ?? 'Retired') : '') : 'Prime coordinates your bots. Leave blank for the default behavior.'}</T>
      <T>Instructions</T>
      <Field accessibilityLabel="Instructions" multiline maxLength={2000} style={{ minHeight: 160, textAlignVertical: 'top' }} value={text} onChangeText={setText} placeholder="What should this bot do, and how should it reply?" />
      <T type="small" tone="muted">{text.length}/2000 · Applies to future replies. Permissions stay the same.</T>
      {!!problem && <T tone="danger">{problem}</T>}
      <Button label="Save DNA" kind="primary" disabled={!!current && !text.trim()} onPress={() => {
        if ((current?.id ?? 'prime') !== id || !bot.editBot(id, text)) return setProblem('Reopen the bot and try again.');
        router.back();
      }} />
      <Button label="Create a child bot" onPress={() => router.push({ pathname: '/share-bot', params: { create: 'yes' } })} />
      <Button label="Manage bots" onPress={() => router.push('/share-bot')} />
    </ScrollView>
  </Screen>;
}
