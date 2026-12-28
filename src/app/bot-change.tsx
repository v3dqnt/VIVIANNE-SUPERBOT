import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Back, Button, Screen, T } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

export default function BotChange() {
  const { bot, apps } = useApp();
  const pending = useWorld((w) => w.management);
  const [draft] = useState(pending);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  async function decide(accept: boolean) {
    if (busy || !draft || pending !== draft) return;
    setBusy(true);
    try {
      if (accept && draft.action === 'grant') {
        const list = await apps?.apps('');
        if (!list?.some((a) => a.slug === draft.value && a.own && a.connected))
          return setProblem('Connect this app in Settings first.');
      }
      if (bot.world().management !== draft || !bot.decideBotChange(accept))
        return setProblem('The bot or its permissions changed. Request a new change.');
      router.back();
    } catch { setProblem('Could not check the app connection. Try again.'); }
    finally { setBusy(false); }
  }
  return <Screen>
    <Back title="Review bot change" />
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      {draft && pending === draft && <>
        <T type="heading">{draft.action.toUpperCase()} · {draft.name}</T>
        {!!draft.value && <T selectable>{draft.value}</T>}
        {draft.action === 'grant' && <T>This bot can read from the connected app. Action confirmations still apply.</T>}
        {draft.action === 'retire' && <T>This removes the bot and its private facts from this phone.</T>}
        <Button label="Confirm" disabled={busy} kind={draft.action === 'retire' ? 'danger' : 'primary'} onPress={() => void decide(true)} />
        <Button label="Reject" disabled={busy} onPress={() => void decide(false)} />
      </>}
      {!!problem && <T tone="danger">{problem}</T>}
    </ScrollView>
  </Screen>;
}
