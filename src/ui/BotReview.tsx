import { useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import type { World } from '../core/world';
import { plain } from '../logic/approvals';
import { Button, T, usePalette } from './kit';
import { Shards } from './Shards';
import { useApp, useWorld } from './state';

type Draft = NonNullable<World['management']>;

const actions: Record<string, [string, string]> = {
  create: ['Hire bot', 'Hired'],
  retire: ['Delete bot', 'Deleted'],
  rename: ['Rename bot', 'Renamed'],
  grant: ['Allow app', 'Allowed app access for'],
  revoke: ['Revoke access', 'Revoked app access for'],
};

export function BotReview({ draft, onResult }: { draft: Draft; onResult: (text: string) => void }) {
  const { bot, apps } = useApp();
  const palette = usePalette();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 360;
  const team = useWorld((w) => w.keptBots);
  const facts = useWorld((w) => w.botFacts?.filter((f) => f.owner === draft.target).length ?? 0);
  const target = team.find((b) => b.id === draft.target);
  const requester = draft.actor === 'prime' ? 'Prime' : team.find((b) => b.id === draft.actor)?.name;
  const { action, value } = draft;
  const name = plain(draft.name);
  const hiring = action === 'create';
  const deleting = action === 'retire';
  const instructions = hiring ? value : deleting && target ? bot.keptBot(target.name)?.persona : undefined;
  const [expanded, expand] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [label, past] = actions[action] ?? ['Approve', 'Updated'];
  async function decide(accept: boolean) {
    if (lock.current || bot.world().management !== draft) return;
    lock.current = true;
    setBusy(true);
    setProblem('');
    try {
      if (accept && draft.action === 'grant') {
        const list = await apps?.apps('');
        if (!list?.some((a) => a.slug === draft.value && a.own && a.connected))
          return setProblem('Connect this app in Settings first.');
      }
      if (bot.world().management !== draft || !bot.decideBotChange(accept))
        return onResult('Nothing changed. Ask for a new request.');
      onResult(accept ? past + ' ' + name + '.' : 'Rejected the request for ' + name + '.');
    } catch {
      setProblem('Could not check the app connection. Try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const long = instructions && (instructions.length > 180 || instructions.split('\n').length > 4);
  return (
    <View style={{ backgroundColor: palette.surface1, borderRadius: 24, padding: 20, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Shards state="resting" size={44} color={palette[target?.hue ?? 'work']} />
        <View style={{ flex: 1, gap: 4 }}>
          <T type="heading">{hiring ? 'Hire ' : deleting ? 'Delete ' : action === 'rename' ? 'Rename ' : 'App access for '}{name}?</T>
          <T type="small" tone="muted">Requested by {requester ?? 'a former bot'}</T>
        </View>
      </View>
      {!!instructions && (
        <View style={{ backgroundColor: palette.surface2, borderRadius: 16, padding: 14, gap: 6 }}>
          <T type="small" tone="muted">{hiring ? 'Proposed instructions' : 'Current instructions'}</T>
          <T selectable numberOfLines={long && !expanded ? 4 : undefined}>{plain(instructions)}</T>
          {!!long && <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => expand(!expanded)}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <T>{expanded ? 'Show less' : 'Read full instructions'}</T>
          </Pressable>}
        </View>
      )}
      {hiring && <T tone="muted">{requester && draft.actor !== 'prime' ? 'Prime and ' + requester + ' will manage this bot.' : 'Prime will manage this bot.'} It starts without connected app access.</T>}
      {deleting && <>
        <T tone="muted">App access: {target?.apps?.join(', ') || 'None'}</T>
        <T tone="danger">This removes {name} from your inbox and deletes {facts} private {facts === 1 ? 'fact' : 'facts'} from this phone. Shared memory stays.</T>
      </>}
      {action === 'rename' && <T>New name: {plain(value)}</T>}
      {action === 'grant' && <T>Allow {name} to use {value}? Action confirmations still apply.</T>}
      {action === 'revoke' && <T>Remove access to {value} for {name}? Other bots keep their access.</T>}
      {!!problem && <T tone="danger" accessibilityLiveRegion="polite">{problem}</T>}
      <View style={{ flexDirection: narrow ? 'column' : 'row', gap: 10 }}>
        <Button label="Reject" style={narrow ? undefined : { flex: 1 }} disabled={busy} onPress={() => void decide(false)} />
        <Button label={busy ? 'Checking...' : label} style={narrow ? undefined : { flex: 1 }} disabled={busy}
          kind={deleting ? 'danger' : 'primary'} onPress={() => void decide(true)} />
      </View>
    </View>
  );
}
